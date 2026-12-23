import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreateBookingInput } from './bookingValidation.js'

const { mockInsertBooking } = vi.hoisted(() => ({
  mockInsertBooking: vi.fn(),
}))

vi.mock('./bookingRepository.js', () => ({
  insertBooking: mockInsertBooking,
}))

import { createBooking } from './bookingService.js'

const firstItem = {
  carId: 1,
  startDate: '2090-01-05T08:00:00.000Z',
  endDate: '2090-01-10T08:00:00.000Z',
  pickupType: 'Office' as const,
  driverUserIds: [7],
}

beforeEach(() => {
  mockInsertBooking.mockReset().mockResolvedValue(100)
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
})
