import { pool, withTransaction } from "../db/database.js";
import type { AuthUser, CustomerType, PublicUser } from "../types/auth.js";

/**
 * The columns the website receives for a user, in the shape of the frontend's
 * User type. A user counts as verified once an admin has approved one of their documents.
 */
const PUBLIC_USER_COLUMNS = `
  u.id,
  u.full_name AS "fullName",
  u.email,
  u.phone,
  u.role,
  u.account_status AS "accountStatus",
  u.profile_image_url AS "profileImageUrl",
  u.created_at AS "createdAt",
  cp.customer_type AS "customerType",
  c.id AS "companyId",
  EXISTS (
    SELECT 1 FROM user_documents d
    WHERE d.user_id = u.id AND d.verification_status = 'Approved'
  ) AS "isVerified"`;

const USER_JOINS = `
  FROM users u
  LEFT JOIN customer_profiles cp ON cp.user_id = u.id
  LEFT JOIN companies c ON c.customer_profile_id = cp.id`;

export interface LoginUserRow extends PublicUser {
  passwordHash: string;
}

export interface ResetTargetUserRow {
  id: number;
  fullName: string;
  email: string;
  accountStatus: string;
}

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

/** For logging in: the public fields plus the password hash. Emails are compared ignoring capitals. */
export async function findUserByEmail(email: string): Promise<LoginUserRow | null> {
  const { rows } = await pool.query<LoginUserRow>(
    `SELECT ${PUBLIC_USER_COLUMNS}, u.password_hash AS "passwordHash"
     ${USER_JOINS}
     WHERE LOWER(u.email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  return rows[0] ?? null;
}

export async function findPublicUserById(id: number): Promise<PublicUser | null> {
  const { rows } = await pool.query<PublicUser>(
    `SELECT ${PUBLIC_USER_COLUMNS} ${USER_JOINS} WHERE u.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

/** The little the authenticate middleware needs to know about the token's user. */
export async function findAuthUserById(id: number): Promise<AuthUser | null> {
  const { rows } = await pool.query<AuthUser>(
    `SELECT
       u.id,
       u.role,
       u.account_status AS "accountStatus",
       cp.customer_type AS "customerType",
       c.id AS "companyId"
     ${USER_JOINS}
     WHERE u.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

/**
 * Creates the user, their customer profile and, for a company, the company,
 * all together: if any part fails, nothing is saved. Returns the new user's id.
 */
export async function createCustomerWithProfile(params: CreateCustomerParams): Promise<number> {
  return withTransaction(async (client) => {
    const { rows: [user] } = await client.query<{ id: number }>(
      `INSERT INTO users (full_name, email, password_hash, phone, role, account_status)
       VALUES ($1, LOWER($2), $3, $4, 'Customer', 'Active')
       RETURNING id`,
      [params.fullName, params.email, params.passwordHash, params.phone ?? null]
    );

    const { rows: [profile] } = await client.query<{ id: number }>(
      `INSERT INTO customer_profiles (user_id, customer_type) VALUES ($1, $2) RETURNING id`,
      [user.id, params.customerType]
    );

    if (params.customerType === "Company") {
      await client.query(
        `INSERT INTO companies (
           customer_profile_id, company_name, registration_number, address, contact_email, contact_phone
         )
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          profile.id,
          params.companyName,
          params.registrationNumber ?? null,
          params.address ?? null,
          params.contactEmail ?? params.email,
          params.contactPhone ?? params.phone ?? null,
        ]
      );
    }

    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id) VALUES ($1, 'Registered', 'users', $1)`,
      [user.id]
    );

    return user.id;
  });
}

export async function findUserForPasswordReset(email: string): Promise<ResetTargetUserRow | null> {
  const { rows } = await pool.query<ResetTargetUserRow>(
    `SELECT id, full_name AS "fullName", email, account_status AS "accountStatus"
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  return rows[0] ?? null;
}

/** Saves a new reset token (only its hash) and cancels the user's older unused ones. */
export async function createPasswordResetToken(params: {
  userId: number;
  tokenHash: string;
  ttlMinutes: number;
}): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [params.userId]
    );
    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + make_interval(mins => $3))`,
      [params.userId, params.tokenHash, params.ttlMinutes]
    );
  });
}

/**
 * Uses the token once: marks it used and changes the password, only if the
 * token exists, is unused and hasn't expired. Returns the user's id, or null.
 */
export async function consumeResetTokenAndUpdatePassword(params: {
  tokenHash: string;
  newPasswordHash: string;
}): Promise<number | null> {
  return withTransaction(async (client) => {
    const { rows: [token] } = await client.query<{ userId: number }>(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id AS "userId"`,
      [params.tokenHash]
    );
    if (!token) return null;

    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      params.newPasswordHash,
      token.userId,
    ]);
    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id) VALUES ($1, 'PASSWORD_RESET', 'users', $1)`,
      [token.userId]
    );
    return token.userId;
  });
}
