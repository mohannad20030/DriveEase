/**
 * SCRUM-36: tests for POST /api/auth/register without a database.
 * The repository is replaced by fakes, so these test the rules, validation and answers.
 */
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loginTokenFrom, makeUser, TEST_JWT_SECRET } from "./testUtils.js";

vi.mock("./authRepository.js", () => ({
  findPublicUserById: vi.fn(),
  findAuthUserById: vi.fn(),
  createCustomerWithProfile: vi.fn(),
  createPasswordResetToken: vi.fn(),
  consumeResetTokenAndUpdatePassword: vi.fn(),
}));
vi.mock("./credentialsRepository.js", () => ({
  findLoginCredentials: vi.fn(),
  findPasswordResetTarget: vi.fn(),
  saveCredentials: vi.fn(),
  updatePasswordHash: vi.fn(),
}));
vi.mock("../utils/mailer.js", () => ({ sendPasswordResetEmail: vi.fn() }));

import { app } from "../app.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { verifyPassword } from "../utils/password.js";
import * as repository from "./authRepository.js";
import * as credentialsRepository from "./credentialsRepository.js";

const repo = vi.mocked(repository);
const credentials = vi.mocked(credentialsRepository);

const individual = () => ({
  fullName: "Sara Haddad",
  email: "Sara@Example.com",
  phone: "+961 70 123 456",
  password: "Secret123",
  customerType: "Individual",
});

const company = () => ({
  ...individual(),
  customerType: "Company",
  companyName: "Fast Logistics",
  registrationNumber: "RN-55",
});

/** The values the service handed to the repository to save. */
const saved = () => repo.createCustomerWithProfile.mock.calls[0][0];

beforeAll(() => {
  vi.stubEnv("JWT_SECRET", TEST_JWT_SECRET);
});

beforeEach(() => {
  vi.resetAllMocks();
  repo.createCustomerWithProfile.mockResolvedValue(makeUser());
});

describe("POST /api/auth/register", () => {
  it("creates an individual account and answers 201 with a login cookie and the user", async () => {
    const res = await request(app).post("/api/auth/register").send(individual());

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual(makeUser());
    expect(verifyAccessToken(loginTokenFrom(res))).toMatchObject({ sub: "7", role: "Customer" });
  });

  it("never sends the password or its hash back", async () => {
    const res = await request(app).post("/api/auth/register").send(individual());

    expect(JSON.stringify(res.body)).not.toMatch(/password|Secret123|argon2/i);
  });

  it("stores the password hashed with argon2, never as plain text", async () => {
    await request(app).post("/api/auth/register").send(individual());

    const { passwordHash } = saved();
    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(passwordHash).not.toContain("Secret123");
    expect(await verifyPassword(passwordHash, "Secret123")).toBe(true);
  });

  it("saves the email in lowercase and trims the text", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ ...individual(), fullName: "  Sara Haddad  ", email: "  SARA@Example.COM " });

    expect(saved()).toMatchObject({ fullName: "Sara Haddad", email: "sara@example.com" });
  });

  it("stores an empty phone as no phone", async () => {
    await request(app).post("/api/auth/register").send({ ...individual(), phone: "" });

    expect(saved().phone).toBeNull();
  });

  it("creates a company account with its company details", async () => {
    const res = await request(app).post("/api/auth/register").send(company());

    expect(res.status).toBe(201);
    expect(saved()).toMatchObject({
      customerType: "Company",
      companyName: "Fast Logistics",
      registrationNumber: "RN-55",
    });
  });

  it("sends the token only in an httpOnly cookie", async () => {
    const res = await request(app).post("/api/auth/register").send(individual());

    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toContain("access_token=");
    expect(res.body).not.toHaveProperty("token");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("refuses an email that is already registered (409), as the database reports it", async () => {
    repo.createCustomerWithProfile.mockRejectedValue(
      Object.assign(new Error("duplicate"), { code: "23505", constraint: "user_credentials_email_key" })
    );

    const res = await request(app).post("/api/auth/register").send(individual());

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: "An account with this email already exists.",
      details: { email: "This email is already registered." },
    });
  });

  it("uses one database call: no email check before, no re-read after", async () => {
    await request(app).post("/api/auth/register").send(individual());

    expect(repo.createCustomerWithProfile).toHaveBeenCalledTimes(1);
    expect(credentials.findLoginCredentials).not.toHaveBeenCalled();
    expect(repo.findPublicUserById).not.toHaveBeenCalled();
  });

  it("doesn't call other duplicates an email problem", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    repo.createCustomerWithProfile.mockRejectedValue(
      Object.assign(new Error("duplicate"), { code: "23505", constraint: "customer_profiles_user_id_key" })
    );

    expect((await request(app).post("/api/auth/register").send(individual())).status).toBe(500);
  });

  it("refuses a company registration number that is already used (409)", async () => {
    repo.createCustomerWithProfile.mockRejectedValue(
      Object.assign(new Error("duplicate"), {
        code: "23505",
        constraint: "companies_registration_number_key",
      })
    );

    const res = await request(app).post("/api/auth/register").send(company());

    expect(res.status).toBe(409);
    expect(res.body.details).toEqual({
      registrationNumber: "This registration number is already registered.",
    });
  });

  it("hides unexpected database errors (500)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    repo.createCustomerWithProfile.mockRejectedValue(new Error("connection lost"));

    const res = await request(app).post("/api/auth/register").send(individual());

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error." });
  });

  describe("validation (400)", () => {
    it.each([
      ["fullName", { fullName: "" }, "Full name must be at least 2 characters."],
      ["fullName", { fullName: undefined }, "Full name is required."],
      ["email", { email: "not-an-email" }, "Enter a valid email address."],
      ["email", { email: undefined }, "Email is required."],
      ["password", { password: "short1" }, "Password must be at least 8 characters."],
      ["password", { password: "x".repeat(129) }, "Password can be at most 128 characters."],
      ["customerType", { customerType: "INDIVIDUAL" }, "Choose Individual or Company."],
      ["customerType", { customerType: undefined }, "Choose Individual or Company."],
      ["phone", { phone: "70123456" }, "Enter the phone with its country code, for example +96170123456."],
    ])("rejects a bad %s", async (field, change, message) => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...individual(), ...change });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Some of the values sent are not valid.");
      expect(res.body.details[field]).toBe(message);
      expect(repo.createCustomerWithProfile).not.toHaveBeenCalled();
    });

    it("requires a company name for company accounts", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ ...company(), companyName: "   " });

      expect(res.status).toBe(400);
      expect(res.body.details).toEqual({ companyName: "Company name is required for company accounts." });
    });

    it("lists every invalid field at once", async () => {
      const res = await request(app).post("/api/auth/register").send({});

      expect(res.status).toBe(400);
      expect(Object.keys(res.body.details).sort()).toEqual(["customerType", "email", "fullName", "password"]);
    });

    it("ignores a role sent by the user: new accounts are always customers", async () => {
      await request(app)
        .post("/api/auth/register")
        .send({ ...individual(), role: "Admin", accountStatus: "Active" });

      expect(saved()).not.toHaveProperty("role");
      expect(saved()).not.toHaveProperty("accountStatus");
    });
  });
});
