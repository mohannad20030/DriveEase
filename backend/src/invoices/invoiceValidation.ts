import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const INVOICE_STATUSES = ['Unpaid', 'Paid', 'Cancelled'] as const

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
const BOOKING_ID_MESSAGE = 'Choose a booking.'
const ID_MESSAGE = 'Invoice id must be a whole number of 1 or more.'
const STATUS_MESSAGE = `Status must be one of: ${INVOICE_STATUSES.join(', ')}.`

export const invoiceIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(LARGEST_ID, ID_MESSAGE),
})

export const listInvoicesQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
  status: z.enum(INVOICE_STATUSES, { error: STATUS_MESSAGE }).optional(),
})

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>

export const changeInvoiceStatusSchema = z.object({
  invoiceStatus: z.enum(INVOICE_STATUSES, { error: STATUS_MESSAGE }),
})

export const createInvoiceSchema = z.object({
  bookingId: z
    .number({ error: BOOKING_ID_MESSAGE })
    .int(BOOKING_ID_MESSAGE)
    .min(1, BOOKING_ID_MESSAGE)
    .max(LARGEST_ID, BOOKING_ID_MESSAGE),
})
