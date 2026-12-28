import { apiRequest } from './client'
import type { Notification } from '../types/notification'

// Gets the notifications of the logged-in user.
export function getNotifications(): Promise<Notification[]> {
  return apiRequest('/notifications/me')
}

// Gets how many notifications are not read yet.
export function getUnreadCount(): Promise<number> {
  return apiRequest<{ count: number }>('/notifications/unread-count').then((r) => r.count)
}

// Marks one notification as read.
export function markAsRead(id: number): Promise<void> {
  return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' })
}

// Marks all the notifications as read.
export function markAllAsRead(): Promise<void> {
  return apiRequest('/notifications/read-all', { method: 'PATCH' })
}
