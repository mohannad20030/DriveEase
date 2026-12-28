import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const BOOKING_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed'] as const

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
const ID_MESSAGE = 'Id must be a whole number of 1 or more.'

export const itemIdParamsSchema = z.object({
  itemId: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(LARGEST_ID, ID_MESSAGE),
})

export const listBookingsQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
  status: z.enum(BOOKING_STATUSES, { error: `Status must be one of: ${BOOKING_STATUSES.join(', ')}.` }).optional(),
  step: z.enum(['approval', 'payment', 'handover', 'return'], { error: 'Choose a valid step.' }).optional(),
})

export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>

export const reviewBookingSchema = z
  .object({
    decision: z.enum(['Approved', 'Rejected'], { error: 'Choose Approved or Rejected.' }),
    notes: z
      .string({ error: 'Notes must be text.' })
      .trim()
      .max(1000, 'Notes can be at most 1000 characters.')
      .nullish()
      .transform((notes) => notes || null),
  })
  .refine((review) => review.decision === 'Approved' || review.notes !== null, {
    path: ['notes'],
    error: 'Tell the customer why you are rejecting this booking.',
  })

export type ReviewBookingInput = z.infer<typeof reviewBookingSchema>

export const cancelUnpaidBookingSchema = z.object({
  reason: z
    .string({ error: 'Tell the customer why you are cancelling this booking.' })
    .trim()
    .min(1, 'Tell the customer why you are cancelling this booking.')
    .max(1000, 'The reason can be at most 1000 characters.'),
})

export const changeItemStatusSchema = z.object({
  itemStatus: z.enum(['Active', 'Completed'], { error: 'Choose Active or Completed.' }),
})

export type NewItemStatus = z.infer<typeof changeItemStatusSchema>['itemStatus']
