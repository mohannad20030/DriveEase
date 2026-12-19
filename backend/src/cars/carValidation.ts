import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const CAR_SORTS = ['newest', 'price-asc', 'price-desc', 'name'] as const

/** GET /api/cars query. Unknown parameters are ignored (search and filters come in SCRUM-54). */
export const listCarsQuerySchema = paginationQuery(9).extend({
  sort: z.enum(CAR_SORTS, { error: `Sort must be one of: ${CAR_SORTS.join(', ')}.` }).default('newest'),
})

export type ListCarsQuery = z.infer<typeof listCarsQuerySchema>

const POSTGRES_MAX_INT = 2_147_483_647
const CAR_ID_MESSAGE = 'Car id must be a whole number of 1 or more.'

/** GET /api/cars/:id route parameter. */
export const carIdParamsSchema = z.object({
  id: z.coerce
    .number({ error: CAR_ID_MESSAGE })
    .int(CAR_ID_MESSAGE)
    .min(1, CAR_ID_MESSAGE)
    .max(POSTGRES_MAX_INT, 'Car id is too large.'),
})
