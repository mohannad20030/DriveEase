import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'
import { BOOKING_STATUSES } from './bookingReviewValidation.js'

const POSTGRES_MAX_INT = 2_147_483_647
const FIVE_MINUTES = 5 * 60 * 1000

// Rule for an id: a whole number of 1 or more.
const positiveId = (label: string) =>
  z.number({ error: `${label} must be a whole number of 1 or more.` })
    .int(`${label} must be a whole number of 1 or more.`)
    .min(1, `${label} must be a whole number of 1 or more.`)
    .max(POSTGRES_MAX_INT, `${label} is too large.`)

const bookingItemSchema = z
  .object({
    carId: positiveId('Car id'),
    startDate: z.iso.datetime({ error: 'Choose a valid start date and time.' }),
    endDate: z.iso.datetime({ error: 'Choose a valid end date and time.' }),
    pickupType: z.enum(['Office', 'Delivery'], {
      error: 'Choose Office pickup or Delivery.',
    }),
    deliveryAddress: z.string().trim().max(500, 'Delivery address is too long.').optional(),
    driverUserIds: z
      .array(positiveId('Driver id'))
      .min(1, 'Assign at least one driver.')
      .max(20, 'A booking item can have at most 20 drivers.'),
  })
  .refine((item) => new Date(item.startDate).getTime() >= Date.now() - FIVE_MINUTES, {
    message: 'The start date cannot be in the past.',
    path: ['startDate'],
  })
  .refine((item) => new Date(item.endDate) > new Date(item.startDate), {
    message: 'End date must be later than start date.',
    path: ['endDate'],
  })
  .refine(
    (item) =>
      item.pickupType !== 'Delivery' ||
      (item.deliveryAddress !== undefined && item.deliveryAddress.length >= 5),
    {
      message: 'Enter a delivery address of at least 5 characters.',
      path: ['deliveryAddress'],
    },
  )
  .refine((item) => new Set(item.driverUserIds).size === item.driverUserIds.length, {
    message: 'A driver cannot be assigned more than once.',
    path: ['driverUserIds'],
  })

export const createBookingSchema = z.object({
  items: z
    .array(bookingItemSchema)
    .min(1, 'Add at least one car to your booking.')
    .max(10, 'A booking can contain at most 10 cars.'),
})

export type CreateBookingInput = z.infer<typeof createBookingSchema>

export const bookingIdParamsSchema = z.object({
  id: z.coerce.number({ error: 'Booking id must be a whole number of 1 or more.' })
    .int('Booking id must be a whole number of 1 or more.')
    .min(1, 'Booking id must be a whole number of 1 or more.')
    .max(POSTGRES_MAX_INT, 'Booking id is too large.'),
})

export const listMyBookingsQuerySchema = paginationQuery(10).extend({
  status: z.enum(BOOKING_STATUSES, { error: `Status must be one of: ${BOOKING_STATUSES.join(', ')}.` }).optional(),
})

export type ListMyBookingsQuery = z.infer<typeof listMyBookingsQuerySchema>
