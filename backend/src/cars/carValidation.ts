import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const CAR_SORTS = ['newest', 'price-asc', 'price-desc', 'name', 'rating'] as const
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
// Checks that the text is a whole number of 1 or more.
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

export const carPhotoParamsSchema = z.object({
  photoId: z.uuid('Photo id is not valid.'),
})

export const CAR_STATUSES = ['Active', 'Inactive', 'Under Maintenance', 'Retired'] as const
export const IMAGE_TYPES = ['Exterior', 'Interior'] as const

/** Admins may also list cars of one status, or of every status ("All"). */
export const adminListCarsQuerySchema = listCarsQuerySchema.and(
  z.object({
    status: z
      .enum([...CAR_STATUSES, 'All'], { error: `Status must be one of: ${[...CAR_STATUSES, 'All'].join(', ')}.` })
      .default('All'),
  }),
)

export type AdminListCarsQuery = z.infer<typeof adminListCarsQuerySchema>

// Rule for a text that cannot be empty, with a maximum length.
const requiredText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} can be at most ${max} characters.`)

// Rule for a text that can be empty. An empty text becomes null.
const optionalText = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text.` })
    .trim()
    .max(max, `${label} can be at most ${max} characters.`)
    .nullish()
    .transform((text) => text || null)

// Rule for a whole number between min and max.
const wholeNumber = (label: string, min: number, max: number) => {
  const message = `${label} must be a whole number from ${min} to ${max}.`
  return z.number({ error: message }).int(message).min(min, message).max(max, message)
}

// Rule for a price: a number that is not negative.
const price = (label: string) =>
  z
    .number({ error: `${label} must be a number.` })
    .min(0, `${label} can't be negative.`)
    .max(MAX_PRICE, `${label} can be at most ${MAX_PRICE}.`)

/** A photo is a link (https://...) or a photo uploaded to our database (/api/cars/photos/...). */
const isLink = (url: string) => /^https?:\/\/\S+$/i.test(url)
// Checks if the photo was uploaded to our database.
const isUploadedPhoto = (url: string) => /^\/api\/cars\/photos\/[0-9a-f-]{36}$/.test(url)
// A photo must be a link or an uploaded photo.
const isPhotoUrl = (url: string) => isLink(url) || isUploadedPhoto(url)

const carImageSchema = z.object({
  imageUrl: z
    .string({ error: 'Photo URL is required.' })
    .trim()
    .max(2000, 'Photo URL can be at most 2000 characters.')
    .refine(isPhotoUrl, 'Photo URL must start with http:// or https://, or be an uploaded photo.'),
  imageType: z.enum(IMAGE_TYPES, { error: 'Photo type must be Exterior or Interior.' }),
  isPrimary: z.boolean({ error: 'isPrimary must be true or false.' }).default(false),
})

const MAX_YEAR = new Date().getFullYear() + 1

/** Body of POST /api/cars and PUT /api/cars/:id. Matches CarInput in the frontend. */
export const carInputSchema = z
  .object({
    categoryId: z
      .number({ error: 'Category id must be a whole number of 1 or more.' })
      .int('Category id must be a whole number of 1 or more.')
      .min(1, 'Category id must be a whole number of 1 or more.')
      .nullable()
      .default(null),
    brand: requiredText('Brand', 100),
    model: requiredText('Model', 100),
    year: wholeNumber('Year', 1950, MAX_YEAR),
    licensePlate: requiredText('License plate', 30),
    color: optionalText('Color', 50),
    description: requiredText('Description', 5000),
    dailyPrice: price('Daily price').refine((value) => value > 0, 'Daily price must be more than 0.'),
    weeklyPrice: price('Weekly price').nullable().default(null),
    monthlyPrice: price('Monthly price').nullable().default(null),
    transmission: z.enum(TRANSMISSIONS, { error: `Transmission must be one of: ${TRANSMISSIONS.join(', ')}.` }),
    fuelType: z.enum(FUEL_TYPES, { error: `Fuel type must be one of: ${FUEL_TYPES.join(', ')}.` }),
    engineCapacity: optionalText('Engine capacity', 50),
    horsepower: wholeNumber('Horsepower', 1, 3000).nullable().default(null),
    fuelConsumption: z
      .number({ error: 'Fuel consumption must be a number.' })
      .min(0, "Fuel consumption can't be negative.")
      .max(100, 'Fuel consumption can be at most 100.')
      .nullable()
      .default(null),
    seats: wholeNumber('Seats', 1, 20),
    doors: wholeNumber('Doors', 1, 10),
    mileagePolicy: optionalText('Mileage policy', 500),
    carStatus: z.enum(CAR_STATUSES, { error: `Status must be one of: ${CAR_STATUSES.join(', ')}.` }).default('Active'),
    featureIds: z
      .array(z.number().int().min(1), { error: 'Feature ids must be a list of whole numbers of 1 or more.' })
      .max(MAX_FEATURES, `Choose at most ${MAX_FEATURES} features.`)
      .default([])
      .transform((ids) => [...new Set(ids)]),
    images: z
      .array(carImageSchema, { error: 'Images must be a list.' })
      .min(1, 'Add at least one photo.')
      .max(20, 'A car can have at most 20 photos.'),
  })
  .refine((car) => car.images.filter((image) => image.isPrimary).length <= 1, {
    message: 'Only one photo can be the main photo.',
    path: ['images'],
  })
  // No photo marked as main: the first one becomes the main photo.
  .transform((car) =>
    car.images.some((image) => image.isPrimary)
      ? car
      : { ...car, images: car.images.map((image, index) => ({ ...image, isPrimary: index === 0 })) },
  )

export type CarInput = z.infer<typeof carInputSchema>

/** GET /api/cars/:id/availability query parameters. */
export const carAvailabilityQuerySchema = z
  .object({
    startDate: z.iso.datetime({ error: 'Choose a valid start date and time.' }),
    endDate: z.iso.datetime({ error: 'Choose a valid end date and time.' }),
  })
  .refine(
    (query) => {
      const endsTooEarly = new Date(query.endDate) <= new Date(query.startDate)
      return !endsTooEarly
    },
    { message: 'End date must be later than start date.', path: ['endDate'] },
  )

export type CarAvailabilityQuery = z.infer<typeof carAvailabilityQuerySchema>
