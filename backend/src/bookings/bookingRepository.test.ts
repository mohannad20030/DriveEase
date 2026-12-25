import { describe, expect, it, vi, beforeEach } from 'vitest'

const {
  mockQuery,
  mockPoolQuery,
  mockWithTransaction,
  mockIsUserVerifiedForBooking,
  mockIsCompanyVerifiedForBooking,
  mockIsDriverEligibleForBooking,
  mockClient,
  mockCustomerProfile,
  mockActiveCompanyDriverIds,
  mockUnavailableCarId,
  mockCancellationStatus,
  mockNotify,
} = vi.hoisted(() => {
  const query = vi.fn()
  return {
    mockQuery: query,
    mockPoolQuery: vi.fn(),
    mockWithTransaction: vi.fn(),
    mockIsUserVerifiedForBooking: vi.fn(),
    mockIsCompanyVerifiedForBooking: vi.fn(),
    mockIsDriverEligibleForBooking: vi.fn(),
    mockClient: { query },
    mockCustomerProfile: {
      customer_type: 'Individual' as 'Individual' | 'Company',
      company_id: null as number | null,
    },
    mockActiveCompanyDriverIds: { value: [] as number[] },
    mockUnavailableCarId: { value: null as number | null },
    mockCancellationStatus: { value: 'Pending' as string | null },
    mockNotify: vi.fn(),
  }
})

vi.mock('../db/database.js', () => ({
  withTransaction: mockWithTransaction,
  pool: { query: mockPoolQuery },
}))

vi.mock('../verification/verificationService.js', () => ({
  isUserVerifiedForBooking: mockIsUserVerifiedForBooking,
  isCompanyVerifiedForBooking: mockIsCompanyVerifiedForBooking,
  isDriverEligibleForBooking: mockIsDriverEligibleForBooking,
}))
vi.mock('../notifications/notificationService.js', () => ({ notify: mockNotify }))

import { cancelBookingByCreator, expireDueBookings, findMyBookings, insertBooking } from './bookingRepository.js'

const car = {
  id: 1,
  daily_price: '50',
  weekly_price: null,
  monthly_price: null,
}

const baseItem = {
  carId: 1,
  startDate: '2090-12-24T10:00:00.000Z',
  endDate: '2090-12-25T10:00:00.000Z',
  driverUserIds: [5],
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
    mockIsDriverEligibleForBooking.mockReset().mockResolvedValue(true)
    mockCustomerProfile.customer_type = 'Individual'
    mockCustomerProfile.company_id = null
    mockActiveCompanyDriverIds.value = []
    mockUnavailableCarId.value = null
    mockCancellationStatus.value = 'Pending'
    mockPoolQuery.mockReset()
    mockNotify.mockReset().mockResolvedValue(undefined)

    mockWithTransaction.mockImplementation(
      async (work: (client: { query: typeof mockQuery }) => Promise<unknown>) =>
        work(mockClient),
    )

    mockQuery.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes('AS is_available')) {
        return { rows: [{ is_available: values?.[0] !== mockUnavailableCarId.value }] }
      }

      if (sql.includes('FROM customer_profiles')) {
        return { rows: [mockCustomerProfile] }
      }

      if (sql.includes('FROM company_members')) {
        const requestedIds = values?.[1] as number[]
        return {
          rows: mockActiveCompanyDriverIds.value
            .filter((id) => requestedIds.includes(id))
            .map((user_id) => ({ user_id })),
        }
      }

      if (sql.includes('FOR UPDATE')) {
        return mockCancellationStatus.value === null
          ? { rows: [] }
          : { rows: [{ booking_status: mockCancellationStatus.value }] }
      }

      if (sql.includes('FROM cars WHERE id')) {
        return { rows: [car] }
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
    expect(mockNotify).toHaveBeenCalledWith(
      5,
      'Booking submitted',
      'Your booking #100 has been submitted for review.',
      mockClient,
    )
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

  it('accepts an Active member of the booking customer company with eligible documents', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42
    mockActiveCompanyDriverIds.value = [7]

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, driverUserIds: [7], pickupType: 'Office' }],
      }),
    ).resolves.toBe(100)

    const membershipCall = mockQuery.mock.calls.find(([sql]) =>
      String(sql).includes('FROM company_members'),
    )
    expect(String(membershipCall?.[0])).toContain("membership_status = 'Active'")
    expect(membershipCall?.[1]).toEqual([42, [7]])
    expect(mockIsDriverEligibleForBooking).toHaveBeenCalledWith(7, mockClient)
    expect(hasBookingInsert()).toBe(true)
  })

  it('allows the company owner to drive without a company_members row', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, driverUserIds: [5], pickupType: 'Office' }],
      }),
    ).resolves.toBe(100)

    expect(mockIsDriverEligibleForBooking).toHaveBeenCalledWith(5, mockClient)
    expect(hasBookingInsert()).toBe(true)
  })

  it('rejects a driver who is not an Active member of the booking customer company before inserts', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, driverUserIds: [7], pickupType: 'Office' }],
      }),
    ).rejects.toMatchObject({ status: 403 })

    expect(mockIsDriverEligibleForBooking).not.toHaveBeenCalled()
    expect(hasBookingInsert()).toBe(false)
  })

  it('rejects a driver without approved identity and licence documents before inserts', async () => {
    mockIsDriverEligibleForBooking.mockResolvedValue(false)

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, pickupType: 'Office' }],
      }),
    ).rejects.toMatchObject({ status: 403 })

    expect(mockIsDriverEligibleForBooking).toHaveBeenCalledWith(5, mockClient)
    expect(hasBookingInsert()).toBe(false)
  })

  it('rejects the entire booking when one of multiple assigned drivers is ineligible', async () => {
    mockCustomerProfile.customer_type = 'Company'
    mockCustomerProfile.company_id = 42
    mockActiveCompanyDriverIds.value = [7, 8]
    mockIsDriverEligibleForBooking.mockImplementation(async (driverUserId: number) => driverUserId === 7)

    await expect(
      insertBooking(5, {
        items: [{ ...baseItem, driverUserIds: [7, 8], pickupType: 'Office' }],
      }),
    ).rejects.toMatchObject({ status: 403 })

    expect(mockIsDriverEligibleForBooking).toHaveBeenNthCalledWith(1, 7, mockClient)
    expect(mockIsDriverEligibleForBooking).toHaveBeenNthCalledWith(2, 8, mockClient)
    expect(hasBookingInsert()).toBe(false)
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
      startDate: '2090-12-26T10:00:00.000Z',
      endDate: '2090-12-28T10:00:00.000Z',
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

    expect(bookingCall?.[1]).toEqual([5, null, 175, 24])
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
      startDate: '2090-12-26T10:00:00.000Z',
      endDate: '2090-12-28T10:00:00.000Z',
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

  it('lists only bookings created by the user or attached to an actively joined company', async () => {
    mockPoolQuery.mockImplementation(async (sql: string) => {
      if (String(sql).includes('COUNT(*)')) return { rows: [{ total: 2 }] }
      return { rows: [{ id: 100, bookingStatus: 'Pending', totalAmount: 75, createdAt: new Date(), items: [] }] }
    })

    const result = await findMyBookings(5, 'Pending', 10, 0)

    expect(result.total).toBe(2)
    expect(mockPoolQuery).toHaveBeenCalledTimes(2)
    for (const [sql, values] of mockPoolQuery.mock.calls) {
      expect(String(sql)).toContain("company_members.membership_status = 'Active'")
      expect(String(sql)).toContain('bookings.user_id = $1')
      expect(values?.[0]).toBe(5)
    }
    expect(String(mockPoolQuery.mock.calls[1][0])).toContain('json_agg')
    expect(String(mockPoolQuery.mock.calls[1][0])).toContain('ORDER BY bookings.created_at DESC, bookings.id DESC')
    expect(mockPoolQuery.mock.calls[0][1]).toEqual([5, 'Pending'])
    expect(mockPoolQuery.mock.calls[1][1]).toEqual([5, 'Pending', 10, 0])
  })

  it('locks the creator-owned pending booking and atomically cancels it and its pending items', async () => {
    await expect(cancelBookingByCreator(5, 100)).resolves.toBe('cancelled')

    const lockCall = mockQuery.mock.calls.find(([sql]) => String(sql).includes('FOR UPDATE'))
    expect(lockCall?.[1]).toEqual([100, 5])
    expect(String(lockCall?.[0])).toContain('user_id = $2')
    expect(mockQuery).toHaveBeenCalledWith(
      "SELECT set_config('app.booking_status_changed_by', $1, true)",
      ['5'],
    )
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("SET booking_status = 'Cancelled'"),
      [100, 5],
    )
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("SET item_status = 'Cancelled'\n       WHERE booking_id = $1 AND item_status = 'Pending'"),
      [100],
    )
    expect(mockWithTransaction).toHaveBeenCalledTimes(1)
    expect(mockNotify).toHaveBeenCalledWith(
      5,
      'Booking cancelled',
      'Your booking #100 has been cancelled.',
      mockClient,
    )
  })

  it('notifies the booking creator when an overdue booking expires', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (String(sql).includes('SELECT id, user_id AS "userId"')) {
        return { rows: [{ id: 100, userId: 5 }] }
      }
      if (String(sql).includes('UPDATE bookings')) {
        return { rows: [{ id: 100, userId: 5 }] }
      }
      if (String(sql).includes('UPDATE booking_items')) {
        return { rowCount: 1, rows: [] }
      }
      return { rows: [] }
    })

    await expect(expireDueBookings()).resolves.toEqual({ bookingsExpired: 1, itemsExpired: 1 })

    expect(mockNotify).toHaveBeenCalledWith(
      5,
      'Booking expired',
      'Your booking #100 has expired.',
      mockClient,
    )
  })

  it('does not update a booking that is missing, not owned, or no longer pending', async () => {
    mockCancellationStatus.value = 'Approved'

    await expect(cancelBookingByCreator(5, 100)).resolves.toBe('not-pending')
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('UPDATE bookings'))).toBe(false)
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('UPDATE booking_items'))).toBe(false)

    mockQuery.mockClear()
    mockCancellationStatus.value = null
    await expect(cancelBookingByCreator(6, 100)).resolves.toBe('not-found')
    const unauthorizedLockCall = mockQuery.mock.calls.find(([sql]) => String(sql).includes('FOR UPDATE'))
    expect(String(unauthorizedLockCall?.[0])).toContain('user_id = $2')
    expect(unauthorizedLockCall?.[1]).toEqual([100, 6])
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('UPDATE bookings'))).toBe(false)
    expect(mockQuery.mock.calls.some(([sql]) => String(sql).includes('UPDATE booking_items'))).toBe(false)
  })
})
