import type { PoolClient } from 'pg'
import { HttpError } from '../errors/httpError.js'
import { countUnreadNotifications, findNotificationsForUser, insertNotification, markAllNotificationsAsRead, markNotificationAsRead, type NotificationRow, } from './notificationRepository.js'

// Sends a notification to a user. The other folders use this function.
export function notify(
  userId: number,
  title: string,
  message: string,
  client?: PoolClient,
): Promise<void> {
  return insertNotification(userId, title, message, client)
}

// Counts the unread notifications of a user.
export function getUnreadNotificationCount(userId: number): Promise<number> {
  return countUnreadNotifications(userId)
}

// Gets the notifications of a user.
export function getMyNotifications(userId: number): Promise<NotificationRow[]> {
  return findNotificationsForUser(userId)
}

// Marks one notification as read, or sends 404 if it is not theirs.
export async function markMyNotificationAsRead(userId: number, notificationId: number): Promise<void> {
  const updated = await markNotificationAsRead(userId, notificationId)
  if (!updated) {
    throw new HttpError(404, 'Notification not found.')
  }
}

// Marks all the notifications of a user as read.
export function markAllMyNotificationsAsRead(userId: number): Promise<void> {
  return markAllNotificationsAsRead(userId)
}
