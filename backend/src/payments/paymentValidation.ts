import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Refunded'] as const

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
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

export const changePaymentStatusSchema = z.object({
  paymentStatus: z.enum(PAYMENT_STATUSES, { error: STATUS_MESSAGE }),
})
