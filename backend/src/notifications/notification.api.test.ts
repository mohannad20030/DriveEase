import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  findTestUser,
  loginTokenFor,
  TEST_ADMIN,
  TEST_CUSTOMER,
  TEST_JWT_SECRET,
} from '../auth/testUtils.js'
import type { AuthUser } from '../types/auth.js'

const {
  mockFindAuthUserById,
  mockGetUnreadNotificationCount,
  mockGetMyNotifications,
  mockMarkMyNotificationAsRead,
  mockMarkAllMyNotificationsAsRead,
  mockNotify,
} = vi.hoisted(() => ({
  mockFindAuthUserById: vi.fn(),
  mockGetUnreadNotificationCount: vi.fn(),
  mockGetMyNotifications: vi.fn(),
  mockMarkMyNotificationAsRead: vi.fn(),
  mockMarkAllMyNotificationsAsRead: vi.fn(),
  mockNotify: vi.fn(),
}))

vi.mock('../auth/authRepository.js', () => ({ findAuthUserById: mockFindAuthUserById }))
vi.mock('./notificationService.js', () => ({
  getMyNotifications: mockGetMyNotifications,
  getUnreadNotificationCount: mockGetUnreadNotificationCount,
  markAllMyNotificationsAsRead: mockMarkAllMyNotificationsAsRead,
  markMyNotificationAsRead: mockMarkMyNotificationAsRead,
  notify: mockNotify,
}))

import { app } from '../app.js'

process.env.JWT_SECRET = TEST_JWT_SECRET

const TEST_PENDING_CUSTOMER: AuthUser = { id: 8, role: 'Customer', accountStatus: 'Pending' }

function sendRequest(method: 'GET' | 'PATCH', path: string, user?: AuthUser) {
  const test = method === 'GET' ? request(app).get(path) : request(app).patch(path)
  return user ? test.set('Authorization', `Bearer ${loginTokenFor(user)}`) : test
}

const protectedEndpoints = [
  { method: 'GET' as const, path: '/api/notifications/me' },
  { method: 'PATCH' as const, path: '/api/notifications/12/read' },
  { method: 'PATCH' as const, path: '/api/notifications/read-all' },
]

describe('GET /api/notifications/unread-count', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(mockFindAuthUserById).mockImplementation((id) =>
      id === TEST_PENDING_CUSTOMER.id ? Promise.resolve(TEST_PENDING_CUSTOMER) : findTestUser(id),
    )
    mockGetUnreadNotificationCount.mockResolvedValue(2)
    mockGetMyNotifications.mockResolvedValue([])
    mockMarkMyNotificationAsRead.mockResolvedValue(undefined)
    mockMarkAllMyNotificationsAsRead.mockResolvedValue(undefined)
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

describe('notification list and read routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(mockFindAuthUserById).mockImplementation((id) =>
      id === TEST_PENDING_CUSTOMER.id ? Promise.resolve(TEST_PENDING_CUSTOMER) : findTestUser(id),
    )
    mockGetMyNotifications.mockResolvedValue([
      { id: 12, userId: TEST_CUSTOMER.id, title: 'Booking approved', message: 'Approved.', isRead: false, createdAt: '2026-12-25T10:00:00.000Z' },
    ])
    mockMarkMyNotificationAsRead.mockResolvedValue(undefined)
    mockMarkAllMyNotificationsAsRead.mockResolvedValue(undefined)
  })

  it('lists the authenticated customer notifications', async () => {
    const response = await sendRequest('GET', '/api/notifications/me', TEST_CUSTOMER)

    expect(response.status).toBe(200)
    expect(response.body).toEqual([
      { id: 12, userId: 7, title: 'Booking approved', message: 'Approved.', isRead: false, createdAt: '2026-12-25T10:00:00.000Z' },
    ])
    expect(mockGetMyNotifications).toHaveBeenCalledWith(TEST_CUSTOMER.id)
  })

  it('marks one notification read for the authenticated customer', async () => {
    const response = await sendRequest('PATCH', '/api/notifications/12/read', TEST_CUSTOMER)

    expect(response.status).toBe(204)
    expect(mockMarkMyNotificationAsRead).toHaveBeenCalledWith(TEST_CUSTOMER.id, 12)
  })

  it('marks all notifications read for the authenticated customer', async () => {
    const response = await sendRequest('PATCH', '/api/notifications/read-all', TEST_CUSTOMER)

    expect(response.status).toBe(204)
    expect(mockMarkAllMyNotificationsAsRead).toHaveBeenCalledWith(TEST_CUSTOMER.id)
  })

  it.each(protectedEndpoints)('rejects unauthenticated $method $path requests', async ({ method, path }) => {
    const response = await sendRequest(method, path)

    expect(response.status).toBe(401)
    expect(mockGetMyNotifications).not.toHaveBeenCalled()
    expect(mockMarkMyNotificationAsRead).not.toHaveBeenCalled()
    expect(mockMarkAllMyNotificationsAsRead).not.toHaveBeenCalled()
  })

  it.each([TEST_ADMIN, TEST_PENDING_CUSTOMER])('rejects non-active customers from notification routes', async (user) => {
    for (const { method, path } of protectedEndpoints) {
      const response = await sendRequest(method, path, user)
      expect(response.status).toBe(403)
    }

    expect(mockGetMyNotifications).not.toHaveBeenCalled()
    expect(mockMarkMyNotificationAsRead).not.toHaveBeenCalled()
    expect(mockMarkAllMyNotificationsAsRead).not.toHaveBeenCalled()
  })

  it('rejects invalid notification IDs before calling the service', async () => {
    const response = await sendRequest('PATCH', '/api/notifications/not-a-number/read', TEST_CUSTOMER)

    expect(response.status).toBe(400)
    expect(mockMarkMyNotificationAsRead).not.toHaveBeenCalled()
  })

  it('returns 404 when the requested notification is not owned by the customer', async () => {
    mockMarkMyNotificationAsRead.mockRejectedValueOnce({ status: 404, message: 'Notification not found.' })

    const response = await sendRequest('PATCH', '/api/notifications/99/read', TEST_CUSTOMER)

    expect(response.status).toBe(404)
    expect(mockMarkMyNotificationAsRead).toHaveBeenCalledWith(TEST_CUSTOMER.id, 99)
  })
})
