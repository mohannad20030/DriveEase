import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const PICKUP_TYPES = ['Office', 'Delivery'] as const
const DELIVERY_STATUSES = [
  'Pending',
  'Scheduled',
  'Out for Delivery',
  'Delivered',
  'Picked Up',
  'Returned',
  'Cancelled',
] as const

const LARGEST_ID = 2_147_483_647
const LARGEST_FEE = 10_000
const DEFAULT_PAGE_SIZE = 10
const ID_MESSAGE = 'Delivery id must be a whole number of 1 or more.'
const STATUS_MESSAGE = `Status must be one of: ${DELIVERY_STATUSES.join(', ')}.`

export const deliveryIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(LARGEST_ID, ID_MESSAGE),
})

export const listDeliveriesQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  pickupType: z.enum(PICKUP_TYPES, { error: 'Type must be Office or Delivery.' }).optional(),
  status: z.enum(DELIVERY_STATUSES, { error: STATUS_MESSAGE }).optional(),
  date: z.iso.date({ error: 'Choose a valid date.' }).optional(),
})

export type ListDeliveriesQuery = z.infer<typeof listDeliveriesQuerySchema>

export const updateDeliverySchema = z
  .object({
    deliveryStatus: z.enum(DELIVERY_STATUSES, { error: STATUS_MESSAGE }),
    scheduledTime: z.iso.datetime({ error: 'Choose a valid date and time.' }).nullable(),
    deliveryFee: z
      .number({ error: 'Enter the delivery fee.' })
      .min(0, 'The delivery fee cannot be negative.')
      .max(LARGEST_FEE, `The delivery fee can be at most ${LARGEST_FEE}.`)
      .multipleOf(0.01, 'The delivery fee can have at most 2 decimals.'),
  })
  .refine((delivery) => delivery.deliveryStatus !== 'Scheduled' || delivery.scheduledTime !== null, {
    path: ['scheduledTime'],
    error: 'Choose a time before you mark it as scheduled.',
  })
