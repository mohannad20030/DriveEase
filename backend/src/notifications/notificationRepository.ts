import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export async function insertNotification(
  userId: number,
  title: string,
  message: string,
  client?: PoolClient,
): Promise<void> {
  const values = [userId, title, message]
  const sql = `INSERT INTO notifications (user_id, title, message)
               VALUES ($1, $2, $3)`

  if (client) {
    await client.query(sql, values)
  } else {
    await pool.query(sql, values)
  }
}

export async function countUnreadNotifications(userId: number): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = false`,
    [userId],
  )
  return rows[0]?.count ?? 0
}
