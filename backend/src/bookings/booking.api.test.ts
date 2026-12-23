import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../errors/httpError.js'

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
}))
vi.mock('./bookingRepository.js', () => ({
  insertBooking: vi.fn(),
}))

import { app } from '../app.js'
import { findAuthUserById } from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'
import { insertBooking } from './bookingRepository.js'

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
})

describe('POST /api/bookings', () => {
  it('returns 403 when the booking repository rejects an unverified customer', async () => {
    vi.mocked(insertBooking).mockRejectedValue(
      new HttpError(403, 'Approved customer documents are required to book a car.'),
    )

    const response = await customerRequest()

    expect(response.status).toBe(403)
    expect(response.body).toEqual({
      error: 'Approved customer documents are required to book a car.',
    })
  })
})
