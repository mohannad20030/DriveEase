import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../errors/httpError.js'

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
}))
vi.mock('./bookingRepository.js', () => ({
  findMyBookings: vi.fn(),
  cancelBookingByCreator: vi.fn(),
}))
vi.mock('./createBookingRepository.js', () => ({ insertBooking: vi.fn() }))
vi.mock('./bookingReviewRepository.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./bookingReviewRepository.js')>()),
  findBookingById: vi.fn(),
}))

import { app } from '../app.js'
import { findAuthUserById } from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'
import { cancelBookingByCreator, findMyBookings } from './bookingRepository.js'
import { insertBooking } from './createBookingRepository.js'
import { findBookingById } from './bookingReviewRepository.js'
import type { BookingDetails } from './bookingSql.js'

process.env.JWT_SECRET = TEST_JWT_SECRET

const customerRequest = () =>
  request(app)
    .post('/api/bookings')
    .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
    .send({
      items: [
        {
          carId: 1,
          startDate: '2090-01-05T08:00:00.000Z',
          endDate: '2090-01-06T08:00:00.000Z',
          pickupType: 'Office',
          driverUserIds: [7],
        },
      ],
    })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(findAuthUserById).mockImplementation(findTestUser)
  vi.mocked(findMyBookings).mockResolvedValue({ rows: [], total: 0 })
  vi.mocked(cancelBookingByCreator).mockResolvedValue('cancelled')
  vi.mocked(findBookingById).mockResolvedValue({ id: 100, bookingStatus: 'Cancelled' } as BookingDetails)
})

const activeCustomerEndpoints = [
  { name: 'GET /api/bookings/me', method: 'get', path: '/api/bookings/me' },
  { name: 'PATCH /api/bookings/100/cancel', method: 'patch', path: '/api/bookings/100/cancel' },
] as const

describe('booking routes require an active customer', () => {
  it.each(activeCustomerEndpoints)('$name rejects an authenticated Admin', async ({ method, path }) => {
    const response = await request(app)[method](path)
      .set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)

    expect(response.status).toBe(403)
    expect(findMyBookings).not.toHaveBeenCalled()
    expect(cancelBookingByCreator).not.toHaveBeenCalled()
  })

  it.each(activeCustomerEndpoints)('$name rejects an authenticated Pending customer', async ({ method, path }) => {
    const pendingCustomer = { ...TEST_CUSTOMER, accountStatus: 'Pending' as const }
    vi.mocked(findAuthUserById).mockResolvedValue(pendingCustomer)

    const response = await request(app)[method](path)
      .set('Authorization', `Bearer ${loginTokenFor(pendingCustomer)}`)

    expect(response.status).toBe(403)
    expect(findMyBookings).not.toHaveBeenCalled()
    expect(cancelBookingByCreator).not.toHaveBeenCalled()
  })
})

describe('POST /api/bookings', () => {
  it('returns 403 when the booking repository rejects an unverified customer', async () => {
    vi.mocked(insertBooking).mockRejectedValue(
      new HttpError(403, 'Your documents must be approved before you can book a car.'),
    )

    const response = await customerRequest()

    expect(response.status).toBe(403)
    expect(response.body).toEqual({
      error: 'Your documents must be approved before you can book a car.',
    })
  })
})

describe('GET /api/bookings/me', () => {
  it('returns the authenticated customer booking page', async () => {
    const bookings = [{
      id: 100,
      bookingStatus: 'Pending',
      totalAmount: 75,
      createdAt: new Date('2090-01-01T00:00:00.000Z'),
      items: [{ id: 200, carId: 1, carName: 'Toyota Corolla', startDate: '2090-01-05T08:00:00.000Z', endDate: '2090-01-06T08:00:00.000Z', itemStatus: 'Pending', dailyPriceSnapshot: 50, itemTotal: 75 }],
    }]
    vi.mocked(findMyBookings).mockResolvedValue({ rows: bookings as unknown as BookingDetails[], total: 1 })

    const response = await request(app)
      .get('/api/bookings/me')
      .query({ page: 1, limit: 10 })
      .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      data: [{
        ...bookings[0],
        createdAt: '2090-01-01T00:00:00.000Z',
        items: bookings[0].items,
      }],
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    })
    expect(findMyBookings).toHaveBeenCalledWith(TEST_CUSTOMER.id, null, 10, 0)
  })

  it('requires authentication and validates pagination', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401)
    const response = await request(app)
      .get('/api/bookings/me?limit=51')
      .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
    expect(response.status).toBe(400)
    expect(findMyBookings).not.toHaveBeenCalled()
  })
})

describe('GET /api/bookings/me?status=', () => {
  const listWithStatus = (status: string) => request(app)
    .get('/api/bookings/me')
    .query({ status })
    .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

  it('filters by status', async () => {
    expect((await listWithStatus('Rejected')).status).toBe(200)
    expect(findMyBookings).toHaveBeenCalledWith(TEST_CUSTOMER.id, 'Rejected', 10, 0)
  })

  it('refuses an unknown status', async () => {
    expect((await listWithStatus('Lost')).status).toBe(400)
  })
})

describe('PATCH /api/bookings/:id/cancel', () => {
  const cancelRequest = (id = '100') => request(app)
    .patch(`/api/bookings/${id}/cancel`)
    .set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

  it('cancels the authenticated customer booking and returns it', async () => {
    const response = await cancelRequest()

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ id: 100, bookingStatus: 'Cancelled' })
    expect(cancelBookingByCreator).toHaveBeenCalledWith(TEST_CUSTOMER.id, 100)
  })

  it('returns 404 for missing or unauthorized bookings', async () => {
    vi.mocked(cancelBookingByCreator).mockResolvedValue('not-found')

    const response = await cancelRequest()

    expect(response.status).toBe(404)
  })

  it('returns 409 when the booking is no longer pending', async () => {
    vi.mocked(cancelBookingByCreator).mockResolvedValue('not-pending')

    const response = await cancelRequest()

    expect(response.status).toBe(409)
  })

  it('rejects an invalid booking id', async () => {
    const response = await cancelRequest('zero')

    expect(response.status).toBe(400)
    expect(cancelBookingByCreator).not.toHaveBeenCalled()
  })
})
