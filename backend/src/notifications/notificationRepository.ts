import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export interface NotificationRow {
  id: number
  userId: number
  title: string
  message: string
  isRead: boolean
  createdAt: Date
}

// Saves a notification, inside a transaction if there is one.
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

// Counts the notifications that the user did not read yet.
export async function countUnreadNotifications(userId: number): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = false`,
    [userId],
  )
  return rows[0]?.count ?? 0
}

// Gets all the notifications of a user, the newest first.
export async function findNotificationsForUser(userId: number): Promise<NotificationRow[]> {
  const { rows } = await pool.query<NotificationRow>(
    `SELECT id,
            user_id AS "userId",
            title,
            message,
            is_read AS "isRead",
            created_at AS "createdAt"
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId],
  )
  return rows
}

// Marks one notification as read. Returns false if it is not theirs.
export async function markNotificationAsRead(userId: number, notificationId: number): Promise<boolean> {
  const result = await pool.query<{ id: number }>(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [notificationId, userId],
  )
  return result.rows.length > 0
}

// Marks all the notifications of a user as read.
export async function markAllNotificationsAsRead(userId: number): Promise<void> {
  await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`,
    [userId],
  )
}
