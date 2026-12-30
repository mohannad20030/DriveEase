import { pool } from '../db/database.js'

// Gets the ids of the user's favorite cars, the newest first.
export async function findFavoriteCarIds(userId: number): Promise<number[]> {
  const result = await pool.query<{ carId: number }>(
    `SELECT car_id AS "carId"
     FROM favorites
     WHERE user_id = $1
     ORDER BY created_at DESC, car_id DESC`,
    [userId],
  )
  return result.rows.map((row) => row.carId)
}

// Saves a favorite car. If it is already saved, nothing changes.
export async function insertFavorite(userId: number, carId: number): Promise<void> {
  await pool.query(
    `INSERT INTO favorites (user_id, car_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, carId],
  )
}

// Removes a favorite car.
export async function deleteFavorite(userId: number, carId: number): Promise<void> {
  await pool.query('DELETE FROM favorites WHERE user_id = $1 AND car_id = $2', [userId, carId])
}
