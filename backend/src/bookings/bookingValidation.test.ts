import { describe, expect, it } from 'vitest'
import { createBookingSchema } from './bookingValidation.js'

const validItem = {
  carId: 1,
  startDate: '2090-12-24T10:00:00.000Z',
  endDate: '2090-12-25T10:00:00.000Z',
  driverUserIds: [7],
}

describe('bookingValidation', () => {
  it('rejects Delivery when the address is missing', () => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Delivery',
        },
      ],
    })

    expect(result.success).toBe(false)
  })

  it('rejects Delivery when the address is too short', () => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Delivery',
          deliveryAddress: 'ABC',
        },
      ],
    })

    expect(result.success).toBe(false)
  })

  it('accepts Delivery with a valid address', () => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Delivery',
          deliveryAddress: 'Beirut, Lebanon',
        },
      ],
    })

    expect(result.success).toBe(true)
  })

  it('accepts Office pickup without a delivery address', () => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Office',
        },
      ],
    })

    expect(result.success).toBe(true)
  })

  it.each([[[7, 7]], [[7, 8]], [[]]])('accepts only one driver for each car, not %j', (driverUserIds) => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Office',
          driverUserIds,
        },
      ],
    })

    expect(result.success).toBe(false)
  })

  it('rejects a start date in the past', () => {
    const result = createBookingSchema.safeParse({
      items: [{ ...validItem, pickupType: 'Office', startDate: '2020-01-01T10:00:00.000Z' }],
    })

    expect(result.error?.issues[0].message).toBe('The start date cannot be in the past.')
  })

  it('accepts a start time chosen two minutes ago', () => {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString()
    const result = createBookingSchema.safeParse({
      items: [{ ...validItem, pickupType: 'Office', startDate: twoMinutesAgo }],
    })

    expect(result.success).toBe(true)
  })
})
