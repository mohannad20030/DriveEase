import type { PoolClient } from 'pg'
import { countUnreadNotifications, insertNotification } from './notificationRepository.js'

export function notify(
  userId: number,
  title: string,
  message: string,
  client?: PoolClient,
): Promise<void> {
  return insertNotification(userId, title, message, client)
}

export function getUnreadNotificationCount(userId: number): Promise<number> {
  return countUnreadNotifications(userId)
}
