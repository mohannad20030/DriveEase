import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
}))

import { app } from '../app.js'
import { findAuthUserById } from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'

process.env.JWT_SECRET = TEST_JWT_SECRET

const ADMIN_REQUESTS = [
  { method: 'get', url: '/api/users' },
  { method: 'get', url: '/api/users/7' },
  { method: 'patch', url: '/api/users/7/status' },
  { method: 'post', url: '/api/cars' },
  { method: 'post', url: '/api/cars/images' },
  { method: 'put', url: '/api/cars/1' },
  { method: 'delete', url: '/api/cars/1' },
  { method: 'post', url: '/api/categories' },
  { method: 'put', url: '/api/categories/1' },
  { method: 'delete', url: '/api/categories/1' },
  { method: 'post', url: '/api/features' },
  { method: 'put', url: '/api/features/1' },
  { method: 'delete', url: '/api/features/1' },
  { method: 'get', url: '/api/maintenance' },
  { method: 'get', url: '/api/maintenance/cars/1/calendar' },
  { method: 'post', url: '/api/maintenance' },
  { method: 'put', url: '/api/maintenance/1' },
  { method: 'delete', url: '/api/maintenance/1' },
  { method: 'get', url: '/api/invoices' },
  { method: 'post', url: '/api/invoices' },
  { method: 'patch', url: '/api/invoices/1/status' },
  { method: 'get', url: '/api/reports/summary' },
  { method: 'get', url: '/api/activity-logs' },
  { method: 'get', url: '/api/payments' },
  { method: 'get', url: '/api/bookings' },
  { method: 'patch', url: '/api/bookings/1/review' },
  { method: 'patch', url: '/api/bookings/items/1/status' },
  { method: 'get', url: '/api/bookings/locations' },
  { method: 'patch', url: '/api/bookings/locations/1' },
  { method: 'patch', url: '/api/payments/1/status' },
  { method: 'get', url: '/api/documents/admin/documents/pending' },
  { method: 'post', url: '/api/documents/admin/documents/review' },
] as const

beforeEach(() => {
  vi.mocked(findAuthUserById).mockImplementation(findTestUser)
})

describe.each(ADMIN_REQUESTS)('$method $url is only for admins', ({ method, url }) => {
  it('refuses a visitor who is not logged in', async () => {
    expect((await request(app)[method](url)).status).toBe(401)
  })

  it('refuses a customer', async () => {
    const res = await request(app)[method](url).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

    expect(res.status).toBe(403)
  })

  it('refuses a suspended admin', async () => {
    vi.mocked(findAuthUserById).mockResolvedValue({ ...TEST_ADMIN, accountStatus: 'Suspended' })

    const res = await request(app)[method](url).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)

    expect(res.status).toBe(401)
  })
})
