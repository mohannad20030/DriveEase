import { describe, expect, it } from 'vitest'
import { createBookingSchema } from './bookingValidation.js'

const validItem = {
  carId: 1,
  startDate: '2026-12-24T10:00:00.000Z',
  endDate: '2026-12-25T10:00:00.000Z',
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

  it('rejects a driver assigned more than once to the same booking item', () => {
    const result = createBookingSchema.safeParse({
      items: [
        {
          ...validItem,
          pickupType: 'Office',
          driverUserIds: [7, 7],
        },
      ],
    })

    expect(result.success).toBe(false)
  })
})
