import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockQuery, mockWithTransaction } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  mockWithTransaction: vi.fn(),
}))

vi.mock('../db/database.js', () => ({
  withTransaction: mockWithTransaction,
}))

import { insertBooking } from './bookingRepository.js'

const car = {
  id: 1,
  daily_price: '50',
  weekly_price: null,
  monthly_price: null,
}

const baseItem = {
  carId: 1,
  startDate: '2026-12-24T10:00:00.000Z',
  endDate: '2026-12-25T10:00:00.000Z',
  driverUserIds: [7],
}

describe('bookingRepository', () => {
  beforeEach(() => {
    mockQuery.mockReset()
    mockWithTransaction.mockReset()

    mockWithTransaction.mockImplementation(
      async (work: (client: { query: typeof mockQuery }) => Promise<unknown>) =>
        work({ query: mockQuery }),
    )

    mockQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('FOR UPDATE')) {
        return { rows: [car] }
      }

      if (sql.includes('FROM cars WHERE id')) {
        return { rows: [car] }
      }

      if (sql.includes('AS is_available')) {
        return { rows: [{ is_available: true }] }
      }

      if (sql.includes('FROM customer_profiles')) {
        return { rows: [{ company_id: null }] }
      }

      if (sql.includes('INSERT INTO bookings')) {
        return { rows: [{ id: 100 }] }
      }

      if (sql.includes('INSERT INTO booking_items')) {
        return { rows: [{ id: 200 }] }
      }

      return { rows: [] }
    })
  })

  it('saves office pickup details correctly', async () => {
    await insertBooking(5, {
      items: [
        {
          ...baseItem,
          pickupType: 'Office',
        },
      ],
    })

    const locationCall = mockQuery.mock.calls.find(([sql]) =>
      sql.includes('INSERT INTO booking_locations'),
    )

    expect(locationCall?.[1]).toEqual([
      200,
      'Office',
      'DriveEase HQ, Beirut',
      null,
      0,
    ])
  })

  it('saves delivery details correctly', async () => {
    await insertBooking(5, {
      items: [
        {
          ...baseItem,
          pickupType: 'Delivery',
          deliveryAddress: '  Beirut, Lebanon  ',
        },
      ],
    })

    const locationCall = mockQuery.mock.calls.find(([sql]) =>
      sql.includes('INSERT INTO booking_locations'),
    )

    expect(locationCall?.[1]).toEqual([
      200,
      'Delivery',
      null,
      'Beirut, Lebanon',
      25,
    ])
  })
})