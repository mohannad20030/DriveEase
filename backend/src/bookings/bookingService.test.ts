import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreateBookingInput } from './bookingValidation.js'

const { mockInsertBooking, mockFindMyBookings, mockCancelBookingByCreator, mockFindBookingById } = vi.hoisted(() => ({
  mockInsertBooking: vi.fn(),
  mockFindMyBookings: vi.fn(),
  mockCancelBookingByCreator: vi.fn(),
  mockFindBookingById: vi.fn(),
}))

vi.mock('./bookingRepository.js', () => ({
  findMyBookings: mockFindMyBookings,
  cancelBookingByCreator: mockCancelBookingByCreator,
}))

vi.mock('./createBookingRepository.js', () => ({ insertBooking: mockInsertBooking }))
vi.mock('./bookingReviewRepository.js', () => ({ findBookingById: mockFindBookingById }))

import { cancelBooking, createBooking, listMyBookings } from './bookingService.js'

const firstItem = {
  carId: 1,
  startDate: '2090-01-05T08:00:00.000Z',
  endDate: '2090-01-10T08:00:00.000Z',
  pickupType: 'Office' as const,
  driverUserIds: [7],
}

beforeEach(() => {
  mockInsertBooking.mockReset().mockResolvedValue(100)
  mockFindMyBookings.mockReset().mockResolvedValue({ rows: [], total: 0 })
  mockCancelBookingByCreator.mockReset().mockResolvedValue('cancelled')
})

describe('bookingService', () => {
  it('rejects overlapping dates for the same car without calling the repository', async () => {
    const input: CreateBookingInput = {
      items: [
        firstItem,
        {
          ...firstItem,
          startDate: '2090-01-09T08:00:00.000Z',
          endDate: '2090-01-12T08:00:00.000Z',
        },
      ],
    }

    await expect(createBooking(5, input)).rejects.toMatchObject({ status: 409 })
    expect(mockInsertBooking).not.toHaveBeenCalled()
  })

  it('passes adjacent dates for the same car to the repository', async () => {
    const input: CreateBookingInput = {
      items: [
        firstItem,
        {
          ...firstItem,
          startDate: firstItem.endDate,
          endDate: '2090-01-12T08:00:00.000Z',
        },
      ],
    }

    await expect(createBooking(5, input)).resolves.toBe(100)
    expect(mockInsertBooking).toHaveBeenCalledWith(5, input)
  })

  it('uses the shared pagination helpers for the authenticated customer booking list', async () => {
    const rows = [{ id: 100, items: [] }]
    mockFindMyBookings.mockResolvedValue({ rows, total: 11 })

    await expect(listMyBookings(5, { page: 2, limit: 10 })).resolves.toEqual({
      data: rows,
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
    })
    expect(mockFindMyBookings).toHaveBeenCalledWith(5, null, 10, 10)
  })

  it('returns the booking after cancelling it', async () => {
    mockFindBookingById.mockResolvedValue({ id: 100, bookingStatus: 'Cancelled' })

    await expect(cancelBooking(5, 100)).resolves.toEqual({ id: 100, bookingStatus: 'Cancelled' })
    expect(mockCancelBookingByCreator).toHaveBeenCalledWith(5, 100)
  })

  it.each([
    ['missing or unauthorized', 'not-found', 404],
    ['no longer pending', 'not-pending', 409],
  ] as const)('returns %s cancellation errors', async (_name, result, status) => {
    mockCancelBookingByCreator.mockResolvedValue(result)

    await expect(cancelBooking(5, 100)).rejects.toMatchObject({ status })
  })
})
