import { pool, withTransaction } from "../db/database.js";
import type { AccountStatus, AuthUser, CustomerType, PublicUser } from "../types/auth.js";
import { saveCredentials, updatePasswordHash } from "./credentialsRepository.js";
import { PUBLIC_USER_COLUMNS, PUBLIC_USER_TABLES } from "./publicUserSql.js";
import { notify } from "../notifications/notificationService.js";

export interface CreateCustomerParams {
  fullName: string;
  email: string;
  passwordHash: string;
  phone?: string | null;
  customerType: CustomerType;
  companyName?: string | null;
  registrationNumber?: string | null;
  address?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

interface NewUserRow {
  id: number;
  fullName: string;
  phone: string | null;
  role: PublicUser["role"];
  accountStatus: AccountStatus;
  createdAt: string;
}

// Gets a user without the password, or null if they do not exist.
export async function findPublicUserById(id: number): Promise<PublicUser | null> {
  const result = await pool.query<PublicUser>(
    `SELECT ${PUBLIC_USER_COLUMNS}
     FROM ${PUBLIC_USER_TABLES}
     WHERE users.id = $1`,
    [id]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// Gets only the id, role and status of a user, to check what they are allowed to do.
export async function findAuthUserById(id: number): Promise<AuthUser | null> {
  const result = await pool.query<AuthUser>(
    `SELECT id, role, account_status AS "accountStatus"
     FROM users
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// Creates the user, credentials, profile and company (if any) in one transaction. If one step fails,
// nothing is saved.
export async function createCustomerWithProfile(params: CreateCustomerParams): Promise<PublicUser> {
  return withTransaction(async (client) => {
    const userResult = await client.query<NewUserRow>(
      `INSERT INTO users (full_name, phone, role, account_status)
       VALUES ($1, $2, 'Customer', 'Active')
       RETURNING
         id,
         full_name AS "fullName",
         phone,
         role,
         account_status AS "accountStatus",
         created_at AS "createdAt"`,
      [params.fullName, params.phone ?? null]
    );
    const newUser = userResult.rows[0];

    const savedEmail = await saveCredentials(client, newUser.id, params.email, params.passwordHash);

    const profileResult = await client.query<{ id: number }>(
      `INSERT INTO customer_profiles (user_id, customer_type)
       VALUES ($1, $2)
       RETURNING id`,
      [newUser.id, params.customerType]
    );
    const profileId = profileResult.rows[0].id;

    let companyId: number | null = null;

    if (params.customerType === "Company") {
      const companyResult = await client.query<{ id: number }>(
        `INSERT INTO companies (
           customer_profile_id, company_name, registration_number, address, contact_email, contact_phone
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          profileId,
          params.companyName,
          params.registrationNumber ?? null,
          params.address ?? null,
          params.contactEmail ?? savedEmail,
          params.contactPhone ?? params.phone ?? null,
        ]
      );
      companyId = companyResult.rows[0].id;
    }

    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES ($1, 'Registered', 'users', $1)`,
      [newUser.id]
    );

    await notify(
      newUser.id,
      "Welcome to DriveEase",
      "Your customer account has been created.",
      client,
    );

    return {
      ...newUser,
      email: savedEmail,
      profileImageUrl: null,
      customerType: params.customerType,
      companyId: companyId,
      isVerified: false,
    };
  });
}

// Cancels the old reset links of the user, then saves the new one.
export async function createPasswordResetToken(params: {
  userId: number;
  tokenHash: string;
  ttlMinutes: number;
}): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [params.userId]
    );

    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
      [params.userId, params.tokenHash, params.ttlMinutes]
    );
  });
}

// Uses the reset link once and saves the new password. Returns null if the link is wrong or expired.
export async function consumeResetTokenAndUpdatePassword(params: {
  tokenHash: string;
  newPasswordHash: string;
}): Promise<number | null> {
  return withTransaction(async (client) => {
    const tokenResult = await client.query<{ userId: number }>(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id AS "userId"`,
      [params.tokenHash]
    );

    if (tokenResult.rows.length === 0) return null;
    const userId = tokenResult.rows[0].userId;

    await updatePasswordHash(client, userId, params.newPasswordHash);

    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES ($1, 'PASSWORD_RESET', 'users', $1)`,
      [userId]
    );

    return userId;
  });
}
