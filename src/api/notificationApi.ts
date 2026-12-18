import { USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, save } from './mockDb'
import type { Notification } from '../types/notification'

export function getNotifications(): Promise<Notification[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      return db().notifications.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }, 200)
  return apiRequest('/notifications')
}

export function getUnreadCount(): Promise<number> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser(false)
      return user ? db().notifications.filter((n) => n.userId === user.id && !n.isRead).length : 0
    }, 50)
  return apiRequest<{ count: number }>('/notifications/unread-count').then((r) => r.count)
}

export function markAsRead(id: number): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const n = db().notifications.find((x) => x.id === id && x.userId === user.id)
      if (n) n.isRead = true
      save()
    }, 100)
  return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function markAllAsRead(): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      db().notifications.forEach((n) => n.userId === user.id && (n.isRead = true))
      save()
    }, 150)
  return apiRequest('/notifications/read-all', { method: 'PATCH' })
}
