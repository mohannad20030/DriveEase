import { pool } from "../db/database.js";

export interface UpdateUserMeParams {
  userId: number;
  fullName?: string;
  /** undefined keeps the phone, null removes it. */
  phone?: string | null;
  profileImageUrl?: string;
}

export async function getUserProfileImageUrl(userId: number): Promise<string | null> {
  const { rows } = await pool.query<{ profileImageUrl: string | null }>(
    `SELECT profile_image_url AS "profileImageUrl" FROM users WHERE id = $1`,
    [userId]
  );
  return rows[0]?.profileImageUrl ?? null;
}

/** Changes only the fields that were sent. Returns false when the user doesn't exist. */
export async function updateUserMe(params: UpdateUserMeParams): Promise<boolean> {
  const { rowCount } = await pool.query(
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
      params.phone !== undefined,
    ]
  );
  return rowCount === 1;
}
