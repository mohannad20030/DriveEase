import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { findTestUser, loginTokenFor, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'

const { mockFindAuthUserById, mockGetUnreadNotificationCount, mockNotify } = vi.hoisted(() => ({
  mockFindAuthUserById: vi.fn(),
  mockGetUnreadNotificationCount: vi.fn(),
  mockNotify: vi.fn(),
}))

vi.mock('../auth/authRepository.js', () => ({ findAuthUserById: mockFindAuthUserById }))
vi.mock('./notificationService.js', () => ({
  getUnreadNotificationCount: mockGetUnreadNotificationCount,
  notify: mockNotify,
}))

import { app } from '../app.js'

process.env.JWT_SECRET = TEST_JWT_SECRET

describe('GET /api/notifications/unread-count', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(mockFindAuthUserById).mockImplementation(findTestUser)
    mockGetUnreadNotificationCount.mockResolvedValue(2)
  })

  it('returns the unread count for the authenticated user only', async () => {
    const response = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ count: 2 })
    expect(mockGetUnreadNotificationCount).toHaveBeenCalledWith(TEST_CUSTOMER.id)
  })

  it('rejects unauthenticated requests without querying a count', async () => {
    const response = await request(app).get('/api/notifications/unread-count')

    expect(response.status).toBe(401)
    expect(mockGetUnreadNotificationCount).not.toHaveBeenCalled()
  })
})
