import type { PoolClient } from 'pg'
import { pool, withTransaction } from '../db/database.js'
import type { CarSort } from './carService.js'
import type { CarInput } from './carValidation.js'
import { buildWhereClause, type CarFilters } from './carFilters.js'
import { deleteUnusedCarPhotos } from './carPhotoRepository.js'

export interface CarRow {
  id: number
  category_id: number | null
  category_name: string | null
  brand: string
  model: string
  year: number
  license_plate: string
  color: string | null
  description: string
  daily_price: string
  weekly_price: string | null
  monthly_price: string | null
  transmission: string
  fuel_type: string
  engine_capacity: string | null
  horsepower: number | null
  fuel_consumption: string | null
  seats: number
  doors: number
  mileage_policy: string | null
  car_status: string
  created_at: Date
  average_rating: string | null
  review_count: number
  images: { id: number; carId: number; imageUrl: string; imageType: string | null; isPrimary: boolean }[]
  features: { id: number; name: string; description: string | null }[]
}

const ORDER_BY: Record<CarSort, string> = {
  newest: 'cars.year DESC, cars.id DESC',
  'price-asc': 'cars.daily_price ASC, cars.id ASC',
  'price-desc': 'cars.daily_price DESC, cars.id DESC',
  name: 'cars.brand ASC, cars.model ASC, cars.id ASC',
  rating: 'average_rating DESC NULLS LAST, review_count DESC, cars.id DESC',
}

const IMAGE_AS_JSON = `json_build_object(
  'id', car_images.id,
  'carId', car_images.car_id,
  'imageUrl', car_images.image_url,
  'imageType', car_images.image_type,
  'isPrimary', COALESCE(car_images.is_primary, false)
)`

const IMAGE_ORDER = `
  COALESCE(car_images.is_primary, false) DESC,
  (car_images.image_type = 'Interior') NULLS LAST,
  car_images.id`

const FEATURES_AS_JSON = `COALESCE((
  SELECT json_agg(
    json_build_object('id', features.id, 'name', features.name, 'description', features.description)
    ORDER BY features.name
  )
  FROM car_features
  JOIN features ON features.id = car_features.feature_id
  WHERE car_features.car_id = cars.id
), '[]')`

const REVIEWS_OF_CAR = `
  FROM reviews
  JOIN booking_items ON booking_items.id = reviews.booking_item_id
  WHERE booking_items.car_id = cars.id`

const RATING = `
  (SELECT ROUND(AVG(reviews.rating), 1) ${REVIEWS_OF_CAR}) AS average_rating,
  (SELECT COUNT(*)::int ${REVIEWS_OF_CAR}) AS review_count`

const SELECT_CARS_WITH_MAIN_PHOTO = `
  SELECT
    cars.*,
    categories.name AS category_name,
    COALESCE((
      SELECT json_agg(${IMAGE_AS_JSON})
      FROM (
        SELECT * FROM car_images
        WHERE car_images.car_id = cars.id
        ORDER BY ${IMAGE_ORDER}
        LIMIT 1
      ) AS car_images
    ), '[]') AS images,
    ${FEATURES_AS_JSON} AS features,
    ${RATING}
  FROM cars
  LEFT JOIN categories ON categories.id = cars.category_id`

// Gets one page of cars that match the status and the filters, and counts how many match in total.
export async function findCarsByStatus(options: {
  status: string | null
  filters?: CarFilters
  searchPlates?: boolean
  sort: CarSort
  limit: number
  offset: number
}): Promise<{ rows: CarRow[]; total: number }> {
  const filters = options.filters ?? {}
  const searchPlates = options.searchPlates ?? false
  const { where, params } = buildWhereClause(options.status, filters, searchPlates)

  const limitPlaceholder = `$${params.length + 1}`
  const offsetPlaceholder = `$${params.length + 2}`

  const listQuery = pool.query<CarRow>(
    `${SELECT_CARS_WITH_MAIN_PHOTO}
     WHERE ${where}
     ORDER BY ${ORDER_BY[options.sort]}
     LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
    [...params, options.limit, options.offset],
  )

  const countQuery = pool.query<{ total: string }>(
    `SELECT COUNT(*) AS total FROM cars WHERE ${where}`,
    params,
  )

  const [listResult, countResult] = await Promise.all([listQuery, countQuery])
  return { rows: listResult.rows, total: Number(countResult.rows[0].total) }
}

// Gets one car with its photos and features, or null if it does not exist.
export async function findCarById(id: number): Promise<CarRow | null> {
  const result = await pool.query<CarRow>(
    `SELECT
       cars.*,
       categories.name AS category_name,
       COALESCE((
         SELECT json_agg(${IMAGE_AS_JSON} ORDER BY ${IMAGE_ORDER})
         FROM car_images
         WHERE car_images.car_id = cars.id
       ), '[]') AS images,
       ${FEATURES_AS_JSON} AS features,
       ${RATING}
     FROM cars
     LEFT JOIN categories ON categories.id = cars.category_id
     WHERE cars.id = $1`,
    [id],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Gets the cars with these ids and one of these statuses, in the same order as the ids.
export async function findCarsByIds(ids: number[], statuses: string[]): Promise<CarRow[]> {
  const result = await pool.query<CarRow>(
    `${SELECT_CARS_WITH_MAIN_PHOTO}
     WHERE cars.id = ANY($1::int[]) AND cars.car_status = ANY($2::text[])
     ORDER BY array_position($1::int[], cars.id)`,
    [ids, statuses],
  )
  return result.rows
}

// Counts how many of these ids really exist in the table.
export async function countExisting(table: 'categories' | 'features', ids: number[]): Promise<number> {
  if (ids.length === 0) return 0

  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM ${table} WHERE id = ANY($1::int[])`,
    [ids],
  )
  return Number(result.rows[0].count)
}

const CAR_COLUMNS = [
  'category_id',
  'brand',
  'model',
  'year',
  'license_plate',
  'color',
  'description',
  'daily_price',
  'weekly_price',
  'monthly_price',
  'transmission',
  'fuel_type',
  'engine_capacity',
  'horsepower',
  'fuel_consumption',
  'seats',
  'doors',
  'mileage_policy',
  'car_status',
]

// Puts the values of a car in the same order as the columns in CAR_COLUMNS.
function getCarValues(car: CarInput): unknown[] {
  return [
    car.categoryId,
    car.brand,
    car.model,
    car.year,
    car.licensePlate,
    car.color,
    car.description,
    car.dailyPrice,
    car.weeklyPrice,
    car.monthlyPrice,
    car.transmission,
    car.fuelType,
    car.engineCapacity,
    car.horsepower,
    car.fuelConsumption,
    car.seats,
    car.doors,
    car.mileagePolicy,
    car.carStatus,
  ]
}

// Deletes the old photos and features of a car, then saves the new ones.
async function replaceImagesAndFeatures(client: PoolClient, carId: number, car: CarInput): Promise<void> {
  await client.query('DELETE FROM car_images WHERE car_id = $1', [carId])

  for (const image of car.images) {
    await client.query(
      'INSERT INTO car_images (car_id, image_url, image_type, is_primary) VALUES ($1, $2, $3, $4)',
      [carId, image.imageUrl, image.imageType, image.isPrimary],
    )
  }

  await client.query('DELETE FROM car_features WHERE car_id = $1', [carId])

  if (car.featureIds.length > 0) {
    await client.query(
      'INSERT INTO car_features (car_id, feature_id) SELECT $1, UNNEST($2::int[]) ON CONFLICT DO NOTHING',
      [carId, car.featureIds],
    )
  }
}

// Saves a new car with its photos and features in one transaction, and returns its id.
export async function insertCar(car: CarInput): Promise<number> {
  return withTransaction(async (client) => {
    const placeholders = CAR_COLUMNS.map((_column, index) => `$${index + 1}`).join(', ')

    const result = await client.query<{ id: number }>(
      `INSERT INTO cars (${CAR_COLUMNS.join(', ')}) VALUES (${placeholders}) RETURNING id`,
      getCarValues(car),
    )
    const newCarId = result.rows[0].id

    await replaceImagesAndFeatures(client, newCarId, car)
    return newCarId
  })
}

// Updates a car with its photos and features. Returns false if the car does not exist.
export async function updateCarById(id: number, car: CarInput): Promise<boolean> {
  return withTransaction(async (client) => {
    const assignments = CAR_COLUMNS.map((column, index) => `${column} = $${index + 2}`).join(', ')

    const result = await client.query(
      `UPDATE cars SET ${assignments} WHERE id = $1`,
      [id, ...getCarValues(car)],
    )
    if (result.rowCount === 0) return false

    await replaceImagesAndFeatures(client, id, car)
    await deleteUnusedCarPhotos(client)
    return true
  })
}

// Checks if the car was ever booked.
export async function carHasBookings(id: number): Promise<boolean> {
  const result = await pool.query('SELECT 1 FROM booking_items WHERE car_id = $1 LIMIT 1', [id])
  return result.rows.length > 0
}

// Deletes a car and its maintenance. Returns false if the car does not exist.
export async function deleteCarById(id: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query('DELETE FROM maintenance WHERE car_id = $1', [id])
    const result = await client.query('DELETE FROM cars WHERE id = $1', [id])
    await deleteUnusedCarPhotos(client)
    return result.rowCount === 1
  })
}
