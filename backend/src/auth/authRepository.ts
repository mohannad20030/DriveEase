import { pool } from "../db/database.js"; // match your export in src/db

export interface AuthUserRow {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string | null;
  role: string;
  accountStatus: string;
  profileImageUrl: string | null;
  customerType: string | null;
  companyId: number | null;
}

export async function findUserByEmail(email: string): Promise<AuthUserRow | null> {
  const { rows } = await pool.query<AuthUserRow>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.password_hash AS "passwordHash",
       u.phone,
       u.role,
       u.account_status AS "accountStatus",
       u.profile_image_url AS "profileImageUrl",
       cp.customer_type AS "customerType",
       c.id AS "companyId"
     FROM users u
     LEFT JOIN customer_profiles cp ON cp.user_id = u.id
     LEFT JOIN companies c ON c.customer_profile_id = cp.id
     WHERE LOWER(u.email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  return rows[0] ?? null;
}

export async function findAuthUserById(
  id: number
): Promise<Omit<AuthUserRow, "passwordHash"> | null> {
  const { rows } = await pool.query<Omit<AuthUserRow, "passwordHash">>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.phone,
       u.role,
       u.account_status AS "accountStatus",
       u.profile_image_url AS "profileImageUrl",
       cp.customer_type AS "customerType",
       c.id AS "companyId"
     FROM users u
     LEFT JOIN customer_profiles cp ON cp.user_id = u.id
     LEFT JOIN companies c ON c.customer_profile_id = cp.id
     WHERE u.id = $1
     LIMIT 1`,
    [id]
  );

  return rows[0] ?? null;
}