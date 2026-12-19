import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const CAR_SORTS = ['newest', 'price-asc', 'price-desc', 'name'] as const

/** GET /api/cars query. Unknown parameters are ignored (search and filters come in SCRUM-54). */
export const listCarsQuerySchema = paginationQuery(9).extend({
  sort: z.enum(CAR_SORTS, { error: `Sort must be one of: ${CAR_SORTS.join(', ')}.` }).default('newest'),
})

export type ListCarsQuery = z.infer<typeof listCarsQuerySchema>
