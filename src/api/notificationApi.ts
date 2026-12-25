import { apiRequest } from './client'
import type { Notification } from '../types/notification'

export function getNotifications(): Promise<Notification[]> {
  return apiRequest('/notifications/me')
}

export function getUnreadCount(): Promise<number> {
  return apiRequest<{ count: number }>('/notifications/unread-count').then((r) => r.count)
}

export function markAsRead(id: number): Promise<void> {
  return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function markAllAsRead(): Promise<void> {
  return apiRequest('/notifications/read-all', { method: 'PATCH' })
}
