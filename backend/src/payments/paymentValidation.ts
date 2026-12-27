import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Refunded'] as const

const PAYMENT_METHODS = ['Card', 'Cash on pickup', 'Bank transfer'] as const

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
const BOOKING_ID_MESSAGE = 'Choose a booking.'
const TRANSFER_REFERENCE_MESSAGE = 'Enter the transfer reference: 6 to 30 letters, numbers or dashes.'
const ID_MESSAGE = 'Payment id must be a whole number of 1 or more.'
const STATUS_MESSAGE = `Status must be one of: ${PAYMENT_STATUSES.join(', ')}.`

export const paymentIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(LARGEST_ID, ID_MESSAGE),
})

export const listPaymentsQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
  status: z.enum(PAYMENT_STATUSES, { error: STATUS_MESSAGE }).optional(),
})

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>

export const createPaymentSchema = z
  .object({
    bookingId: z
      .number({ error: BOOKING_ID_MESSAGE })
      .int(BOOKING_ID_MESSAGE)
      .min(1, BOOKING_ID_MESSAGE)
      .max(LARGEST_ID, BOOKING_ID_MESSAGE),
    paymentMethod: z.enum(PAYMENT_METHODS, { error: `Choose one of: ${PAYMENT_METHODS.join(', ')}.` }),
    transferReference: z
      .string({ error: TRANSFER_REFERENCE_MESSAGE })
      .trim()
      .regex(/^[A-Za-z0-9-]{6,30}$/, TRANSFER_REFERENCE_MESSAGE)
      .optional(),
  })
  .refine((input) => input.paymentMethod !== 'Bank transfer' || input.transferReference !== undefined, {
    path: ['transferReference'],
    error: TRANSFER_REFERENCE_MESSAGE,
  })

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>

export const changePaymentStatusSchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUSES, { error: STATUS_MESSAGE }),
})
