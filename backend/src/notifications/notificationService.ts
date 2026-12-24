import type { PoolClient } from 'pg'
import { insertNotification } from './notificationRepository.js'

export function notify(
  userId: number,
  title: string,
  message: string,
  client?: PoolClient,
): Promise<void> {
  return insertNotification(userId, title, message, client)
}
