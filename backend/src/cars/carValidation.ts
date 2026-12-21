import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const CAR_SORTS = ['newest', 'price-asc', 'price-desc', 'name'] as const
export const TRANSMISSIONS = ['Automatic', 'Manual'] as const
export const FUEL_TYPES = ['Petrol', 'Diesel', 'Hybrid', 'Electric'] as const

const MAX_PRICE = 1_000_000
const MAX_FEATURES = 20

/** An optional whole number of 1 or more, sent as text in the URL. */
const optionalId = (message: string) =>
  z.coerce.number({ error: message }).int(message).min(1, message).max(2_147_483_647, message).optional()

/** An optional price of 0 or more, sent as text in the URL. */
const optionalPrice = (label: string) => {
  const message = `${label} must be a number of 0 or more.`
  return z.coerce
    .number({ error: message })
    .min(0, message)
    .max(MAX_PRICE, `${label} can be at most ${MAX_PRICE}.`)
    .optional()
}

/**
 * featureIds can arrive as "1,3" or as ?featureIds=1&featureIds=3.
 * Both become a list of unique numbers, e.g. [1, 3].
 */
const FEATURE_IDS_MESSAGE = 'Feature ids must be whole numbers of 1 or more, separated by commas.'
const isId = (part: string) => /^[1-9]\d{0,9}$/.test(part) && Number(part) <= 2_147_483_647

const featureIdsSchema = z.preprocess(
  (value) =>
    (Array.isArray(value) ? value.join(',') : String(value))
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  z
    .array(z.string())
    .max(MAX_FEATURES, `Choose at most ${MAX_FEATURES} features.`)
    .refine((parts) => parts.every(isId), FEATURE_IDS_MESSAGE)
    .transform((parts) => [...new Set(parts.map(Number))]),
)

/** GET /api/cars query: paging, sorting, search and filters. Unknown parameters are ignored. */
export const listCarsQuerySchema = paginationQuery(9)
  .extend({
    sort: z.enum(CAR_SORTS, { error: `Sort must be one of: ${CAR_SORTS.join(', ')}.` }).default('newest'),
    search: z
      .string({ error: 'Search must be text.' })
      .trim()
      .max(100, 'Search can be at most 100 characters.')
      .transform((text) => text || undefined)
      .optional(),
    categoryId: optionalId('Category id must be a whole number of 1 or more.'),
    transmission: z.enum(TRANSMISSIONS, { error: `Transmission must be one of: ${TRANSMISSIONS.join(', ')}.` }).optional(),
    fuelType: z.enum(FUEL_TYPES, { error: `Fuel type must be one of: ${FUEL_TYPES.join(', ')}.` }).optional(),
    minSeats: z.coerce
      .number({ error: 'Minimum seats must be a whole number from 1 to 20.' })
      .int('Minimum seats must be a whole number from 1 to 20.')
      .min(1, 'Minimum seats must be a whole number from 1 to 20.')
      .max(20, 'Minimum seats must be a whole number from 1 to 20.')
      .optional(),
    minPrice: optionalPrice('Minimum price'),
    maxPrice: optionalPrice('Maximum price'),
    featureIds: featureIdsSchema.optional(),
  })
  .refine((query) => query.minPrice === undefined || query.maxPrice === undefined || query.minPrice <= query.maxPrice, {
    message: 'Maximum price must be at least the minimum price.',
    path: ['maxPrice'],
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
/** GET /api/cars/:id/availability query parameters. */
export const carAvailabilityQuerySchema = z
  .object({
    startDate: z.iso.date({ error: 'Start date must be a valid date (YYYY-MM-DD).' }),
    endDate: z.iso.date({ error: 'End date must be a valid date (YYYY-MM-DD).' }),
  })
  .refine((query) => query.endDate > query.startDate, {
    message: 'End date must be later than start date.',
    path: ['endDate'],
  })

export type CarAvailabilityQuery = z.infer<typeof carAvailabilityQuerySchema>
