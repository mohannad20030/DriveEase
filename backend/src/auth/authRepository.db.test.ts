/**
 * SCRUM-36 / SCRUM-40: the real SQL for registering and finding users, run
 * against a real PostgreSQL database.
 *
 * Skipped unless TEST_DATABASE_URL is set. These tests EMPTY the user tables of
 * that database, so its name must end in "_test" (never the shared Neon database).
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type * as AuthRepository from "./authRepository.js";
import type * as UserRepository from "../users/userRepository.js";
import type * as CredentialsRepository from "./credentialsRepository.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("auth SQL against a real database", () => {
  let pool: Pool;
  let repo: typeof AuthRepository;
  let credentials: typeof CredentialsRepository;
  let users: typeof UserRepository;

  const count = async (table: string) =>
    Number((await pool.query(`SELECT COUNT(*) FROM ${table}`)).rows[0].count);

  const individual = (overrides: Partial<AuthRepository.CreateCustomerParams> = {}) => ({
    fullName: "Sara Haddad",
    email: "sara@example.com",
    passwordHash: "$argon2id$fake",
    phone: "+961 70 123 456",
    customerType: "Individual" as const,
    ...overrides,
  });

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1);
    if (!databaseName.endsWith("_test")) {
      throw new Error(
        `TEST_DATABASE_URL points to "${databaseName}". These tests delete data, so its name must end in "_test".`
      );
    }
    process.env.DATABASE_URL = testDatabaseUrl;
    ({ pool } = await import("../db/database.js"));
    repo = await import("./authRepository.js");
    credentials = await import("./credentialsRepository.js");
    users = await import("../users/userRepository.js");
    await pool.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE password_reset_tokens, activity_logs, user_documents, companies, customer_profiles, user_credentials, users RESTART IDENTITY CASCADE"
    );
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("registers an individual: a user, a customer profile and no company", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    const user = await repo.findPublicUserById(id);

    expect(user).toMatchObject({
      id,
      fullName: "Sara Haddad",
      email: "sara@example.com",
      role: "Customer",
      accountStatus: "Active",
      customerType: "Individual",
      companyId: null,
      isVerified: false,
    });
    expect(user!.createdAt).toBeInstanceOf(Date);
    expect(await count("companies")).toBe(0);
  });

  it("registers a company with its company row, using the account email as contact", async () => {
    const { id } = await repo.createCustomerWithProfile(
      individual({ email: "karim@fast.com", customerType: "Company", companyName: "Fast Logistics", registrationNumber: "RN-1" })
    );

    const user = await repo.findPublicUserById(id);
    const { rows } = await pool.query("SELECT company_name, registration_number, contact_email FROM companies");

    expect(user).toMatchObject({ customerType: "Company", companyId: expect.any(Number) });
    expect(rows).toEqual([{ company_name: "Fast Logistics", registration_number: "RN-1", contact_email: "karim@fast.com" }]);
  });

  it("saves the email in lowercase and logs the registration", async () => {
    const { id } = await repo.createCustomerWithProfile(individual({ email: "Sara@Example.COM" }));

    expect((await repo.findPublicUserById(id))!.email).toBe("sara@example.com");
    const { rows } = await pool.query("SELECT user_id, action FROM activity_logs");
    expect(rows).toEqual([{ user_id: id, action: "Registered" }]);
  });

  it("refuses a second account with the same email, even with other capitals", async () => {
    await repo.createCustomerWithProfile(individual());

    await expect(repo.createCustomerWithProfile(individual({ email: "SARA@example.com" }))).rejects.toMatchObject({
      code: "23505",
      constraint: "user_credentials_email_key",
    });
    expect(await count("users")).toBe(1);
  });

  it("saves nothing when the company part fails (all or nothing)", async () => {
    await repo.createCustomerWithProfile(
      individual({ email: "a@fast.com", customerType: "Company", companyName: "A", registrationNumber: "RN-1" })
    );

    await expect(
      repo.createCustomerWithProfile(
        individual({ email: "b@fast.com", customerType: "Company", companyName: "B", registrationNumber: "RN-1" })
      )
    ).rejects.toMatchObject({ code: "23505", constraint: "companies_registration_number_key" });

    expect(await count("users")).toBe(1);
    expect(await count("customer_profiles")).toBe(1);
  });

  it("returns the new user from the saved rows, the same as reading it back", async () => {
    const created = await repo.createCustomerWithProfile(
      individual({ email: "karim@fast.com", customerType: "Company", companyName: "Fast", registrationNumber: "RN-2" })
    );

    expect(created).toEqual(await repo.findPublicUserById(created.id));
  });

  it("reads only the id, password hash and status for login, ignoring capitals", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());

    expect(await credentials.findLoginCredentials("SARA@EXAMPLE.COM")).toEqual({
      id,
      passwordHash: "$argon2id$fake",
      accountStatus: "Active",
    });
    expect(await credentials.findLoginCredentials("nobody@example.com")).toBeNull();
  });

  it("keeps the email and password hash only in user_credentials, never in users", async () => {
    const { id } = await repo.createCustomerWithProfile(individual({ email: "Sara@Example.com" }));

    const usersColumns = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'users'"
    );
    const savedCredentials = await pool.query("SELECT user_id, email, password_hash FROM user_credentials");

    const columnNames = usersColumns.rows.map((row) => row.column_name);
    expect(columnNames).not.toContain("password_hash");
    expect(columnNames).not.toContain("email");
    expect(savedCredentials.rows).toEqual([{ user_id: id, email: "sara@example.com", password_hash: "$argon2id$fake" }]);
  });

  it("saves nothing in user_credentials when registering fails", async () => {
    await repo.createCustomerWithProfile(individual());

    await expect(repo.createCustomerWithProfile(individual())).rejects.toMatchObject({ code: "23505" });

    expect(await count("user_credentials")).toBe(1);
  });

  it("finds the account for a reset email by its email, without the password hash", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());

    const target = await credentials.findPasswordResetTarget("SARA@example.com");

    expect(target).toEqual({ id, fullName: "Sara Haddad", email: "sara@example.com", accountStatus: "Active" });
    expect(await credentials.findPasswordResetTarget("nobody@example.com")).toBeNull();
  });

  it("a reset link changes the password in user_credentials, and works only once", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    await repo.createPasswordResetToken({ userId: id, tokenHash: "a".repeat(64), ttlMinutes: 60 });

    const firstTry = await repo.consumeResetTokenAndUpdatePassword({ tokenHash: "a".repeat(64), newPasswordHash: "$argon2id$new" });
    const secondTry = await repo.consumeResetTokenAndUpdatePassword({ tokenHash: "a".repeat(64), newPasswordHash: "$argon2id$other" });

    expect(firstTry).toBe(id);
    expect(secondTry).toBeNull();
    expect((await credentials.findLoginCredentials("sara@example.com"))!.passwordHash).toBe("$argon2id$new");
  });

  it("changes a password: the new hash is saved and the change is logged", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());

    expect(await credentials.findPasswordHashByUserId(id)).toBe("$argon2id$fake");
    await credentials.changePasswordHash(id, "$argon2id$changed");

    expect(await credentials.findPasswordHashByUserId(id)).toBe("$argon2id$changed");
    const log = await pool.query("SELECT action FROM activity_logs WHERE user_id = $1 ORDER BY id", [id]);
    expect(log.rows.map((row) => row.action)).toEqual(["Registered", "PASSWORD_CHANGED"]);
    expect(await credentials.findPasswordHashByUserId(999)).toBeNull();
  });

  it("keeps one photo per user, and gives every new photo a new address", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    expect((await repo.findPublicUserById(id))!.profileImageUrl).toBeNull();

    await users.saveAvatar(id, { image: Buffer.from("first"), mimeType: "image/png" });
    const firstUrl = (await repo.findPublicUserById(id))!.profileImageUrl!;
    await users.saveAvatar(id, { image: Buffer.from("second"), mimeType: "image/jpeg" });
    const secondUrl = (await repo.findPublicUserById(id))!.profileImageUrl!;

    expect(secondUrl).not.toBe(firstUrl);
    expect(await users.findAvatarById(firstUrl.split("/").pop()!)).toBeNull();
    expect(await users.findAvatarById(secondUrl.split("/").pop()!)).toEqual({
      image: Buffer.from("second"),
      mimeType: "image/jpeg",
    });
  });

  it("changes an email: only the new one can log in, and old reset links stop working", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    await repo.createPasswordResetToken({ userId: id, tokenHash: "b".repeat(64), ttlMinutes: 60 });

    await credentials.changeEmail(id, "Sara.New@Example.com");

    expect(await credentials.findLoginCredentials("sara@example.com")).toBeNull();
    expect((await credentials.findLoginCredentials("sara.new@example.com"))!.id).toBe(id);
    const oldLink = await repo.consumeResetTokenAndUpdatePassword({ tokenHash: "b".repeat(64), newPasswordHash: "x" });
    expect(oldLink).toBeNull();
  });

  it("refuses to change to an email that another account uses", async () => {
    await repo.createCustomerWithProfile(individual({ email: "taken@example.com" }));
    const { id } = await repo.createCustomerWithProfile(individual());

    await expect(credentials.changeEmail(id, "TAKEN@example.com")).rejects.toMatchObject({
      constraint: "user_credentials_email_key",
    });
    expect((await repo.findPublicUserById(id))!.email).toBe("sara@example.com");
  });

  it("deleting a user also deletes their credentials", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    await pool.query("DELETE FROM activity_logs");
    await pool.query("DELETE FROM notifications WHERE user_id = $1", [id]);
    await pool.query("DELETE FROM customer_profiles WHERE user_id = $1", [id]);

    await pool.query("DELETE FROM users WHERE id = $1", [id]);

    expect(await count("user_credentials")).toBe(0);
  });

  it("never includes the password hash in the public user", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());

    expect(JSON.stringify(await repo.findPublicUserById(id))).not.toContain("argon2");
  });

  it("gives the authenticate middleware the role and status from the database", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    await pool.query("UPDATE users SET account_status = 'Suspended' WHERE id = $1", [id]);

    expect(await repo.findAuthUserById(id)).toEqual({ id, role: "Customer", accountStatus: "Suspended" });
    expect(await repo.findAuthUserById(999)).toBeNull();
  });

  it("marks a user verified only when the ID and both sides of the license are approved", async () => {
    const { id } = await repo.createCustomerWithProfile(individual());
    await pool.query(
      `INSERT INTO user_documents (user_id, document_type, document_side)
       VALUES ($1, 'Passport', NULL), ($1, 'Driving License', 'Front'), ($1, 'Driving License', 'Back')`,
      [id]
    );
    const approve = (condition: string) =>
      pool.query(`UPDATE user_documents SET verification_status = 'Approved' WHERE ${condition}`);
    const isVerified = async () => (await repo.findPublicUserById(id))!.isVerified;

    expect(await isVerified()).toBe(false);

    await approve("document_type = 'Passport'");
    expect(await isVerified()).toBe(false);

    await approve("document_side = 'Front'");
    expect(await isVerified()).toBe(false);

    await approve("document_side = 'Back'");
    expect(await isVerified()).toBe(true);
  });

  it("finds an admin, who has no customer profile", async () => {
    const { rows: [admin] } = await pool.query(
      "INSERT INTO users (full_name, role, account_status) VALUES ('Admin', 'Admin', 'Active') RETURNING id"
    );
    await pool.query(
      "INSERT INTO user_credentials (user_id, email, password_hash) VALUES ($1, 'admin@driveease.com', 'x')",
      [admin.id]
    );

    expect(await repo.findPublicUserById(admin.id)).toMatchObject({ role: "Admin", customerType: null, companyId: null });
  });
});
