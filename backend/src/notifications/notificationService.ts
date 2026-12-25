import type { PoolClient } from 'pg'
import { HttpError } from '../errors/httpError.js'
import {
  countUnreadNotifications,
  findNotificationsForUser,
  insertNotification,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationRow,
} from './notificationRepository.js'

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

export function getMyNotifications(userId: number): Promise<NotificationRow[]> {
  return findNotificationsForUser(userId)
}

export async function markMyNotificationAsRead(userId: number, notificationId: number): Promise<void> {
  const updated = await markNotificationAsRead(userId, notificationId)
  if (!updated) {
    throw new HttpError(404, 'Notification not found.')
  }
}

export function markAllMyNotificationsAsRead(userId: number): Promise<void> {
  return markAllNotificationsAsRead(userId)
}
