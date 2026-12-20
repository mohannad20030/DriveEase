import { pool } from "../db/database.js";

export interface UpdateUserMeParams {
  userId: number;
  fullName?: string;
  phone?: string | null;
  profileImageUrl?: string;
}

export async function getUserProfileImageUrl(
  userId: number
): Promise<string | null> {
  const { rows } = await pool.query<{ profile_image_url: string | null }>(
    `SELECT profile_image_url FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0]?.profile_image_url ?? null;
}

export async function updateUserMe(params: UpdateUserMeParams) {
  const { rows } = await pool.query(
    `UPDATE users
     SET
       full_name = COALESCE($2, full_name),
       phone = COALESCE($3, phone),
       profile_image_url = COALESCE($4, profile_image_url)
     WHERE id = $1
     RETURNING
       id,
       full_name AS "fullName",
       email,
       phone,
       role,
       account_status AS "accountStatus",
       profile_image_url AS "profileImageUrl",
       created_at AS "createdAt"`,
    [
      params.userId,
      params.fullName ?? null,
      params.phone ?? null,
      params.profileImageUrl ?? null,
    ]
  );

  return rows[0] ?? null;
}