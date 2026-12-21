import type { PoolClient } from "pg";
import { pool } from "../db/database.js";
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

export async function updatePasswordHash(client: PoolClient, userId: number, passwordHash: string): Promise<void> {
  await client.query(
    `UPDATE user_credentials
     SET password_hash = $2, password_changed_at = NOW()
     WHERE user_id = $1`,
    [userId, passwordHash]
  );
}
