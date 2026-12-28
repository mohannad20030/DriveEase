import type { PoolClient } from "pg";
import { pool, withTransaction } from "../db/database.js";
import type { AccountStatus } from "../types/auth.js";

export interface LoginCredentials {
  id: number;
  passwordHash: string;
  accountStatus: AccountStatus;
}

export interface PasswordResetTarget {
  id: number;
  fullName: string;
  email: string;
  accountStatus: AccountStatus;
}

// Finds the password hash and the account status by email.
export async function findLoginCredentials(email: string): Promise<LoginCredentials | null> {
  const result = await pool.query<LoginCredentials>(
    `SELECT
       users.id,
       user_credentials.password_hash AS "passwordHash",
       users.account_status AS "accountStatus"
     FROM user_credentials
     JOIN users ON users.id = user_credentials.user_id
     WHERE user_credentials.email = LOWER($1)
     LIMIT 1`,
    [email]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// Finds the user who wants to reset their password, by email.
export async function findPasswordResetTarget(email: string): Promise<PasswordResetTarget | null> {
  const result = await pool.query<PasswordResetTarget>(
    `SELECT
       users.id,
       users.full_name AS "fullName",
       user_credentials.email,
       users.account_status AS "accountStatus"
     FROM user_credentials
     JOIN users ON users.id = user_credentials.user_id
     WHERE user_credentials.email = LOWER($1)
     LIMIT 1`,
    [email]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// Saves the email and the password hash of a new user.
export async function saveCredentials(
  client: PoolClient,
  userId: number,
  email: string,
  passwordHash: string
): Promise<string> {
  const result = await client.query<{ email: string }>(
    `INSERT INTO user_credentials (user_id, email, password_hash)
     VALUES ($1, LOWER($2), $3)
     RETURNING email`,
    [userId, email, passwordHash]
  );
  return result.rows[0].email;
}

// Saves the new password hash.
export async function updatePasswordHash(client: PoolClient, userId: number, passwordHash: string): Promise<void> {
  await client.query(
    `UPDATE user_credentials
     SET password_hash = $2, password_changed_at = NOW()
     WHERE user_id = $1`,
    [userId, passwordHash]
  );
}

// Gets the saved password hash of a user.
export async function findPasswordHashByUserId(userId: number): Promise<string | null> {
  const result = await pool.query<{ passwordHash: string }>(
    `SELECT password_hash AS "passwordHash" FROM user_credentials WHERE user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0].passwordHash;
}

// Changes the password, cancels the old reset links and saves it in the activity logs.
export async function changePasswordHash(userId: number, passwordHash: string): Promise<void> {
  await withTransaction(async (client) => {
    await updatePasswordHash(client, userId, passwordHash);
    await cancelResetLinks(client, userId);
    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES ($1, 'PASSWORD_CHANGED', 'users', $1)`,
      [userId]
    );
  });
}

// Cancels the reset links that were not used yet.
async function cancelResetLinks(client: PoolClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE password_reset_tokens
     SET used_at = NOW()
     WHERE user_id = $1 AND used_at IS NULL`,
    [userId]
  );
}

// Changes the email, cancels the old reset links and saves it in the activity logs.
export async function changeEmail(userId: number, newEmail: string): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE user_credentials SET email = LOWER($2) WHERE user_id = $1`,
      [userId, newEmail]
    );
    await cancelResetLinks(client, userId);
    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES ($1, 'EMAIL_CHANGED', 'users', $1)`,
      [userId]
    );
  });
}
