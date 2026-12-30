import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const POSTGRES_MAX_INT = 2_147_483_647
const RATING_MESSAGE = 'Choose from 1 to 5 stars.'

// Checks that an id is a whole number of 1 or more.
const idSchema = (message: string) => z.coerce.number({ error: message }).int(message).min(1, message).max(POSTGRES_MAX_INT, message)

export const listReviewsQuerySchema = paginationQuery(5).extend({
  carId: idSchema('Car id must be a whole number of 1 or more.'),
})

export const reviewIdParamsSchema = z.object({
  id: idSchema('Review id must be a whole number of 1 or more.'),
})

export const reviewInputSchema = z.object({
  bookingItemId: idSchema('Booking item id must be a whole number of 1 or more.'),
  rating: z.number({ error: RATING_MESSAGE }).int(RATING_MESSAGE).min(1, RATING_MESSAGE).max(5, RATING_MESSAGE),
  comment: z
    .string({ error: 'The comment must be text.' })
    .trim()
    .max(500, 'The comment can be at most 500 characters.')
    .transform((text) => text || null)
    .nullish()
    .transform((text) => text ?? null),
})

export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>
export type ReviewInput = z.infer<typeof reviewInputSchema>
