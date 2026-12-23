import { pool } from "../db/database.js";

export interface UpdateUserMeParams {
  userId: number;
  fullName?: string;
  phone?: string | null;
}

export async function updateUserMe(params: UpdateUserMeParams): Promise<boolean> {
  const phoneWasSent = params.phone !== undefined;

  const result = await pool.query(
    `UPDATE users
     SET
       full_name = COALESCE($2, full_name),
       phone = CASE WHEN $4 THEN $3 ELSE phone END
     WHERE id = $1`,
    [
      params.userId,
      params.fullName ?? null,
      params.phone ?? null,
      phoneWasSent,
    ]
  );

  return result.rowCount === 1;
}

export interface Avatar {
  image: Buffer;
  mimeType: string;
}

export async function saveAvatar(userId: number, avatar: Avatar): Promise<void> {
  await pool.query(
    `INSERT INTO user_avatars (user_id, image, mime_type)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
     SET id = gen_random_uuid(), image = $2, mime_type = $3`,
    [userId, avatar.image, avatar.mimeType]
  );
}

export async function findAvatarById(avatarId: string): Promise<Avatar | null> {
  const result = await pool.query<Avatar>(
    `SELECT image, mime_type AS "mimeType" FROM user_avatars WHERE id = $1`,
    [avatarId]
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}
