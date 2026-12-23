import type { PoolClient } from 'pg'
import { pool, withTransaction } from '../db/database.js'
import type { CarSort } from './carService.js'
import type { CarInput } from './carValidation.js'
import { toSearchPattern } from '../utils/search.js'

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
  images: { id: number; carId: number; imageUrl: string; imageType: string | null; isPrimary: boolean }[]
  features: { id: number; name: string; description: string | null }[]
}

const ORDER_BY: Record<CarSort, string> = {
  newest: 'cars.year DESC, cars.id DESC',
  'price-asc': 'cars.daily_price ASC, cars.id ASC',
  'price-desc': 'cars.daily_price DESC, cars.id DESC',
  name: 'cars.brand ASC, cars.model ASC, cars.id ASC',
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

const CAR_NAME = `(cars.brand || ' ' || cars.model)`

export interface CarFilters {
  search?: string
  categoryId?: number
  transmission?: string
  fuelType?: string
  minSeats?: number
  minPrice?: number
  maxPrice?: number
  featureIds?: number[]
}

function buildWhereClause(
  status: string | null,
  filters: CarFilters,
  searchPlates: boolean,
): { where: string; params: unknown[] } {
  const params: unknown[] = []
  const conditions: string[] = []

  function addCondition(value: unknown, makeCondition: (placeholder: string) => string) {
    params.push(value)
    const placeholder = `$${params.length}`
    conditions.push(makeCondition(placeholder))
  }

  if (status !== null) {
    addCondition(status, (placeholder) => `cars.car_status = ${placeholder}`)
  }

  if (filters.search) {
    const searchPattern = toSearchPattern(filters.search)
    if (searchPlates) {
      addCondition(
        searchPattern,
        (placeholder) => `(${CAR_NAME} ILIKE ${placeholder} OR cars.license_plate ILIKE ${placeholder})`,
      )
    } else {
      addCondition(searchPattern, (placeholder) => `${CAR_NAME} ILIKE ${placeholder}`)
    }
  }

  if (filters.categoryId !== undefined) {
    addCondition(filters.categoryId, (placeholder) => `cars.category_id = ${placeholder}`)
  }
  if (filters.transmission) {
    addCondition(filters.transmission, (placeholder) => `cars.transmission = ${placeholder}`)
  }
  if (filters.fuelType) {
    addCondition(filters.fuelType, (placeholder) => `cars.fuel_type = ${placeholder}`)
  }
  if (filters.minSeats !== undefined) {
    addCondition(filters.minSeats, (placeholder) => `cars.seats >= ${placeholder}`)
  }
  if (filters.minPrice !== undefined) {
    addCondition(filters.minPrice, (placeholder) => `cars.daily_price >= ${placeholder}`)
  }
  if (filters.maxPrice !== undefined) {
    addCondition(filters.maxPrice, (placeholder) => `cars.daily_price <= ${placeholder}`)
  }

  if (filters.featureIds && filters.featureIds.length > 0) {
    const requiredFeatureCount = filters.featureIds.length
    addCondition(
      filters.featureIds,
      (placeholder) => `(
        SELECT COUNT(*) FROM car_features
        WHERE car_features.car_id = cars.id AND car_features.feature_id = ANY(${placeholder}::int[])
      ) = ${requiredFeatureCount}`,
    )
  }

  if (conditions.length === 0) {
    return { where: 'TRUE', params }
  }
  return { where: conditions.join(' AND '), params }
}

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
    `SELECT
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
       ${FEATURES_AS_JSON} AS features
     FROM cars
     LEFT JOIN categories ON categories.id = cars.category_id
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
       ${FEATURES_AS_JSON} AS features
     FROM cars
     LEFT JOIN categories ON categories.id = cars.category_id
     WHERE cars.id = $1`,
    [id],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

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

export interface CarPhoto {
  image: Buffer
  mimeType: string
}

export async function insertCarPhoto(photo: CarPhoto): Promise<string> {
  const result = await pool.query<{ id: string }>(
    'INSERT INTO uploaded_car_photos (image, mime_type) VALUES ($1, $2) RETURNING id',
    [photo.image, photo.mimeType],
  )
  return result.rows[0].id
}

export async function findCarPhotoById(id: string): Promise<CarPhoto | null> {
  const result = await pool.query<CarPhoto>(
    'SELECT image, mime_type AS "mimeType" FROM uploaded_car_photos WHERE id = $1',
    [id],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

async function deleteUnusedCarPhotos(client: PoolClient): Promise<void> {
  await client.query(`
    DELETE FROM uploaded_car_photos
    WHERE created_at < NOW() - INTERVAL '1 day'
      AND NOT EXISTS (
        SELECT 1 FROM car_images
        WHERE car_images.image_url = '/api/cars/photos/' || uploaded_car_photos.id
      )
  `)
}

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

export async function carHasBookings(id: number): Promise<boolean> {
  const result = await pool.query('SELECT 1 FROM booking_items WHERE car_id = $1 LIMIT 1', [id])
  return result.rows.length > 0
}

export async function deleteCarById(id: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query('DELETE FROM maintenance WHERE car_id = $1', [id])
    const result = await client.query('DELETE FROM cars WHERE id = $1', [id])
    await deleteUnusedCarPhotos(client)
    return result.rowCount === 1
  })
}
