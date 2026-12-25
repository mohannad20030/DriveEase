import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPoolQuery, mockClientQuery } = vi.hoisted(() => ({
  mockPoolQuery: vi.fn(),
  mockClientQuery: vi.fn(),
}))

vi.mock('../db/database.js', () => ({ pool: { query: mockPoolQuery } }))

import {
  countUnreadNotifications,
  findNotificationsForUser,
  insertNotification,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from './notificationRepository.js'

describe('notificationRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPoolQuery.mockResolvedValue({ rows: [] })
    mockClientQuery.mockResolvedValue({ rows: [] })
  })

  it('stores a notification using parameterized recipient, title, and message values', async () => {
    await insertNotification(7, 'Booking approved', 'Your booking was approved.')

    expect(mockPoolQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications (user_id, title, message)'),
      [7, 'Booking approved', 'Your booking was approved.'],
    )
  })

  it('uses the supplied transaction client when inserting a notification', async () => {
    const client = { query: mockClientQuery } as never

    await insertNotification(7, 'Booking approved', 'Your booking was approved.', client)

    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      [7, 'Booking approved', 'Your booking was approved.'],
    )
    expect(mockPoolQuery).not.toHaveBeenCalled()
  })

  it('counts only unread notifications for the requested user', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ count: 3 }] })

    await expect(countUnreadNotifications(7)).resolves.toBe(3)

    expect(mockPoolQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE user_id = $1 AND is_read = false'),
      [7],
    )
  })

  it('returns zero when the user has no unread notification rows', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [] })

    await expect(countUnreadNotifications(7)).resolves.toBe(0)
  })

  it('lists only the requested user notifications newest first', async () => {
    const notifications = [
      { id: 12, userId: 7, title: 'New', message: 'Newer notice', isRead: false, createdAt: new Date('2026-12-25T12:00:00Z') },
      { id: 11, userId: 7, title: 'Old', message: 'Older notice', isRead: true, createdAt: new Date('2026-12-24T12:00:00Z') },
    ]
    mockPoolQuery.mockResolvedValueOnce({ rows: notifications })

    await expect(findNotificationsForUser(7)).resolves.toEqual(notifications)

    expect(mockPoolQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE user_id = $1'),
      [7],
    )
    expect(String(mockPoolQuery.mock.calls[0][0])).toContain('ORDER BY created_at DESC, id DESC')
  })

  it('marks one notification read only when it belongs to the requested user', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 12 }] })

    await expect(markNotificationAsRead(7, 12)).resolves.toBe(true)

    expect(mockPoolQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND user_id = $2'),
      [12, 7],
    )
  })

  it('returns false when a notification is missing or belongs to another user', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [] })

    await expect(markNotificationAsRead(7, 12)).resolves.toBe(false)
    expect(mockPoolQuery).toHaveBeenCalledWith(expect.any(String), [12, 7])
  })

  it('marks only the requested user unread notifications as read', async () => {
    await markAllNotificationsAsRead(7)

    expect(mockPoolQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE user_id = $1 AND is_read = false'),
      [7],
    )
  })
})
