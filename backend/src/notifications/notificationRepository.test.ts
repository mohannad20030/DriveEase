import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockPoolQuery, mockClientQuery } = vi.hoisted(() => ({
  mockPoolQuery: vi.fn(),
  mockClientQuery: vi.fn(),
}))

vi.mock('../db/database.js', () => ({ pool: { query: mockPoolQuery } }))

import { countUnreadNotifications, insertNotification } from './notificationRepository.js'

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
})
