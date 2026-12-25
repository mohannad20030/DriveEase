import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockFindNotifications, mockMarkOne, mockMarkAll } = vi.hoisted(() => ({
  mockFindNotifications: vi.fn(),
  mockMarkOne: vi.fn(),
  mockMarkAll: vi.fn(),
}))

vi.mock('./notificationRepository.js', () => ({
  countUnreadNotifications: vi.fn(),
  findNotificationsForUser: mockFindNotifications,
  insertNotification: vi.fn(),
  markAllNotificationsAsRead: mockMarkAll,
  markNotificationAsRead: mockMarkOne,
}))

import { markAllMyNotificationsAsRead, markMyNotificationAsRead } from './notificationService.js'

describe('notificationService read operations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockMarkOne.mockResolvedValue(true)
    mockMarkAll.mockResolvedValue(undefined)
  })

  it('returns 404 when the notification is missing or belongs to another user', async () => {
    mockMarkOne.mockResolvedValueOnce(false)

    await expect(markMyNotificationAsRead(7, 12)).rejects.toMatchObject({ status: 404 })
    expect(mockMarkOne).toHaveBeenCalledWith(7, 12)
  })

  it('passes the authenticated user ID to the mark-all repository operation', async () => {
    await markAllMyNotificationsAsRead(7)

    expect(mockMarkAll).toHaveBeenCalledWith(7)
  })
})
