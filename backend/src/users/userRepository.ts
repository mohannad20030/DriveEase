import { pool } from "../db/database.js";

export interface UpdateUserMeParams {
  userId: number;
  fullName?: string;
  phone?: string | null;
  profileImageUrl?: string;
}

export async function getUserProfileImageUrl(userId: number): Promise<string | null> {
  const result = await pool.query<{ profileImageUrl: string | null }>(
    `SELECT profile_image_url AS "profileImageUrl" FROM users WHERE id = $1`,
    [userId]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0].profileImageUrl;
}

export async function updateUserMe(params: UpdateUserMeParams): Promise<boolean> {
  const phoneWasSent = params.phone !== undefined;

  const result = await pool.query(
    `UPDATE users
     SET
       full_name = COALESCE($2, full_name),
       phone = CASE WHEN $5 THEN $3 ELSE phone END,
       profile_image_url = COALESCE($4, profile_image_url)
     WHERE id = $1`,
    [
      params.userId,
      params.fullName ?? null,
      params.phone ?? null,
      params.profileImageUrl ?? null,
      phoneWasSent,
    ]
  );

  return result.rowCount === 1;
}
