import { describe, expect, it, vi, beforeEach } from 'vitest'

const {
  mockQuery,
  mockWithTransaction,
  mockIsUserVerifiedForBooking,
  mockIsCompanyVerifiedForBooking,
  mockClient,
  mockCustomerProfile,
  mockUnavailableCarId,
} = vi.hoisted(() => {
  const query = vi.fn()
  return {
    mockQuery: query,
    mockWithTransaction: vi.fn(),
    mockIsUserVerifiedForBooking: vi.fn(),
    mockIsCompanyVerifiedForBooking: vi.fn(),
    mockClient: { query },
    mockCustomerProfile: {
      customer_type: 'Individual' as 'Individual' | 'Company',
      company_id: null as number | null,
    },
    mockUnavailableCarId: { value: null as number | null },
  }
})

vi.mock('../db/database.js', () => ({
  withTransaction: mockWithTransaction,
}))

vi.mock('../verification/verificationService.js', () => ({
  isUserVerifiedForBooking: mockIsUserVerifiedForBooking,
  isCompanyVerifiedForBooking: mockIsCompanyVerifiedForBooking,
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

const hasBookingInsert = () =>
  mockQuery.mock.calls.some(([sql]) =>
    /INSERT INTO (bookings|booking_items|booking_locations|booking_drivers)/.test(String(sql)),
  )

describe('bookingRepository', () => {
  beforeEach(() => {
    mockQuery.mockReset()
    mockWithTransaction.mockReset()
    mockIsUserVerifiedForBooking.mockReset().mockResolvedValue(true)
    mockIsCompanyVerifiedForBooking.mockReset().mockResolvedValue(true)
    mockCustomerProfile.customer_type = 'Individual'
    mockCustomerProfile.company_id = null
    mockUnavailableCarId.value = null

    mockWithTransaction.mockImplementation(
      async (work: (client: { query: typeof mockQuery }) => Promise<unknown>) =>
        work(mockClient),
    )

    mockQuery.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes('FOR UPDATE')) {
        return { rows: [car] }
      }

      if (sql.includes('FROM cars WHERE id')) {
        return { rows: [car] }
      }

      if (sql.includes('AS is_available')) {
        return { rows: [{ is_available: values?.[0] !== mockUnavailableCarId.value }] }
      }

      if (sql.includes('FROM customer_profiles')) {
        return { rows: [mockCustomerProfile] }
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
    expect(mockWithTransaction).toHaveBeenCalledTimes(1)
    expect(mockIsUserVerifiedForBooking).toHaveBeenCalledWith(5, mockClient)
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

  it('checks company verification with the transaction client', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42

    await insertBooking(5, {
      items: [{ ...baseItem, pickupType: 'Office' }],
    })

    expect(mockIsCompanyVerifiedForBooking).toHaveBeenCalledWith(42, mockClient)
    expect(mockIsUserVerifiedForBooking).not.toHaveBeenCalled()
  })

  it('rejects an unverified company before inserting booking records', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42
    mockIsCompanyVerifiedForBooking.mockResolvedValue(false)

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, pickupType: 'Office' }],
      }),
    ).rejects.toMatchObject({ status: 403 })

    expect(mockIsCompanyVerifiedForBooking).toHaveBeenCalledWith(42, mockClient)
    expect(hasBookingInsert()).toBe(false)
  })

  it('rejects an unverified customer before inserting booking records', async () => {
    mockIsUserVerifiedForBooking.mockResolvedValue(false)

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, pickupType: 'Office' }],
      }),
    ).rejects.toMatchObject({ status: 403 })

    expect(mockIsUserVerifiedForBooking).toHaveBeenCalledWith(5, mockClient)
    expect(hasBookingInsert()).toBe(false)
  })

  it('stores each item total and the sum as total_amount', async () => {
    const secondItem = {
      ...baseItem,
      carId: 2,
      startDate: '2026-12-26T10:00:00.000Z',
      endDate: '2026-12-28T10:00:00.000Z',
      pickupType: 'Delivery' as const,
      deliveryAddress: 'Beirut, Lebanon',
    }
    await insertBooking(5, {
      items: [
        { ...baseItem, pickupType: 'Office' },
        secondItem,
      ],
    })

    const bookingCall = mockQuery.mock.calls.find(([sql]) =>
      String(sql).includes('INSERT INTO bookings'),
    )
    const itemCalls = mockQuery.mock.calls.filter(([sql]) =>
      String(sql).includes('INSERT INTO booking_items'),
    )

    expect(bookingCall?.[1]).toEqual([5, null, 175])
    expect(itemCalls.map(([, values]) => values?.[5])).toEqual([50, 125])
    const availabilityCalls = mockQuery.mock.calls.filter(([sql]) =>
      String(sql).includes('AS is_available'),
    )
    expect(availabilityCalls.map(([, values]) => values)).toEqual([
      [baseItem.carId, baseItem.startDate, baseItem.endDate],
      [secondItem.carId, secondItem.startDate, secondItem.endDate],
    ])
  })

  it('rejects the whole request when any car is unavailable', async () => {
    const secondItem = {
      ...baseItem,
      carId: 2,
      startDate: '2026-12-26T10:00:00.000Z',
      endDate: '2026-12-28T10:00:00.000Z',
      pickupType: 'Office' as const,
    }
    mockUnavailableCarId.value = secondItem.carId

    await expect(
      insertBooking(5, {
        items: [
          { ...baseItem, pickupType: 'Office' },
          secondItem,
        ],
      }),
    ).rejects.toMatchObject({ status: 409 })

    expect(mockQuery.mock.calls.filter(([sql]) => String(sql).includes('AS is_available'))
      .map(([, values]) => values)).toEqual([
      [baseItem.carId, baseItem.startDate, baseItem.endDate],
      [secondItem.carId, secondItem.startDate, secondItem.endDate],
    ])
    expect(hasBookingInsert()).toBe(false)
  })
})
