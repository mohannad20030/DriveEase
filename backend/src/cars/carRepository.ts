import type { PoolClient } from 'pg'
import { pool, withTransaction } from '../db/database.js'
import type { CarSort } from './carService.js'
import type { CarInput } from './carValidation.js'

/** A cars row joined with its category, images and features, as PostgreSQL returns it. */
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

// Fixed SQL for each sort option. The id at the end keeps the order stable between pages.
const ORDER_BY: Record<CarSort, string> = {
  newest: 'c.year DESC, c.id DESC',
  'price-asc': 'c.daily_price ASC, c.id ASC',
  'price-desc': 'c.daily_price DESC, c.id DESC',
  name: 'c.brand ASC, c.model ASC, c.id ASC',
}

// Pieces of SQL shared by the list and details queries. "c" is the cars table.

/** One image row "i" as the JSON object the API sends. */
const IMAGE_JSON = `json_build_object(
  'id', i.id, 'carId', i.car_id, 'imageUrl', i.image_url,
  'imageType', i.image_type, 'isPrimary', COALESCE(i.is_primary, false))`

/** Main image first, then exterior before interior, then oldest first. */
const IMAGE_ORDER = `COALESCE(i.is_primary, false) DESC, (i.image_type = 'Interior') NULLS LAST, i.id`

/** The car's features as a JSON array, in alphabetical order ([] if it has none). */
const FEATURES_SQL = `COALESCE((
  SELECT json_agg(json_build_object('id', f.id, 'name', f.name, 'description', f.description) ORDER BY f.name)
  FROM car_features cf
  JOIN features f ON f.id = cf.feature_id
  WHERE cf.car_id = c.id
), '[]')`

/** Optional filters for the car list. Every one that is set must match. */
export interface CarFilters {
  /** Text to find anywhere in "brand model", ignoring capital letters. */
  search?: string
  categoryId?: number
  transmission?: string
  fuelType?: string
  minSeats?: number
  minPrice?: number
  maxPrice?: number
  /** The car must have ALL of these features. */
  featureIds?: number[]
}

/** Makes % and _ in the user's search mean themselves instead of LIKE wildcards. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`)

/**
 * Builds the WHERE clause for the list and the count. Values are never written
 * into the SQL: each one gets a $1, $2... placeholder, which prevents SQL injection.
 */
function buildWhere(
  status: string | null,
  filters: CarFilters,
  searchPlates: boolean,
): { where: string; params: unknown[] } {
  const params: unknown[] = []
  const conditions: string[] = []
  const add = (value: unknown, condition: (placeholder: string) => string) => {
    params.push(value)
    conditions.push(condition(`$${params.length}`))
  }

  if (status !== null) add(status, (p) => `c.car_status = ${p}`)
  if (filters.search) {
    // Written exactly like the idx_cars_name_trgm index (schema.sql), so the index can be used.
    add(`%${escapeLike(filters.search)}%`, (p) =>
      searchPlates
        ? `((c.brand || ' ' || c.model) ILIKE ${p} OR c.license_plate ILIKE ${p})`
        : `(c.brand || ' ' || c.model) ILIKE ${p}`,
    )
  }
  if (filters.categoryId !== undefined) add(filters.categoryId, (p) => `c.category_id = ${p}`)
  if (filters.transmission) add(filters.transmission, (p) => `c.transmission = ${p}`)
  if (filters.fuelType) add(filters.fuelType, (p) => `c.fuel_type = ${p}`)
  if (filters.minSeats !== undefined) add(filters.minSeats, (p) => `c.seats >= ${p}`)
  if (filters.minPrice !== undefined) add(filters.minPrice, (p) => `c.daily_price >= ${p}`)
  if (filters.maxPrice !== undefined) add(filters.maxPrice, (p) => `c.daily_price <= ${p}`)
  if (filters.featureIds?.length) {
    const count = filters.featureIds.length
    add(
      filters.featureIds,
      (p) => `(SELECT COUNT(*) FROM car_features cf WHERE cf.car_id = c.id AND cf.feature_id = ANY(${p}::int[])) = ${count}`,
    )
  }

  return { where: conditions.length ? conditions.join(' AND ') : 'TRUE', params }
}

/**
 * One page of cars. status null means cars of every status (admins only).
 * searchPlates also matches the search text against license plates (admins only).
 */
export async function findCarsByStatus(options: {
  status: string | null
  filters?: CarFilters
  searchPlates?: boolean
  sort: CarSort
  limit: number
  offset: number
}): Promise<{ rows: CarRow[]; total: number }> {
  const { status, filters = {}, searchPlates = false, sort, limit, offset } = options
  const { where, params } = buildWhere(status, filters, searchPlates)

  const listQuery = pool.query<CarRow>(
    `SELECT
       c.*,
       cat.name AS category_name,
       -- Only the main image (or the first one if none is marked main) for list pages.
       COALESCE((
         SELECT json_agg(${IMAGE_JSON})
         FROM (
           SELECT * FROM car_images i
           WHERE i.car_id = c.id
           ORDER BY ${IMAGE_ORDER}
           LIMIT 1
         ) i
       ), '[]') AS images,
       ${FEATURES_SQL} AS features
     FROM cars c
     LEFT JOIN categories cat ON cat.id = c.category_id
     WHERE ${where}
     ORDER BY ${ORDER_BY[sort]}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  )
  const countQuery = pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM cars c WHERE ${where}`, params)

  const [list, count] = await Promise.all([listQuery, countQuery])
  return { rows: list.rows, total: Number(count.rows[0].total) }
}

/**
 * One car with everything the details page shows: its category, ALL its
 * images (main image first, then exterior, then interior) and its features.
 * Returns null when no car has this id. The car's status is not checked here;
 * the service decides who may see which cars.
 */
export async function findCarById(id: number): Promise<CarRow | null> {
  const { rows } = await pool.query<CarRow>(
    `SELECT
       c.*,
       cat.name AS category_name,
       COALESCE((
         SELECT json_agg(${IMAGE_JSON} ORDER BY ${IMAGE_ORDER})
         FROM car_images i
         WHERE i.car_id = c.id
       ), '[]') AS images,
       ${FEATURES_SQL} AS features
     FROM cars c
     LEFT JOIN categories cat ON cat.id = c.category_id
     WHERE c.id = $1`,
    [id],
  )
  return rows[0] ?? null
}

// ---------- Writing cars (admin) ----------

/** How many of these category or feature ids really exist. */
export async function countExisting(table: 'categories' | 'features', ids: number[]): Promise<number> {
  if (ids.length === 0) return 0
  const { rows } = await pool.query<{ count: string }>(`SELECT COUNT(*) AS count FROM ${table} WHERE id = ANY($1::int[])`, [
    ids,
  ])
  return Number(rows[0].count)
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

/** The car's column values, in the same order as CAR_COLUMNS. */
const carValues = (car: CarInput) => [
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

/** Replaces all of a car's photos and features with the ones given. */
async function saveImagesAndFeatures(client: PoolClient, carId: number, car: CarInput): Promise<void> {
  await client.query('DELETE FROM car_images WHERE car_id = $1', [carId])
  for (const image of car.images) {
    await client.query('INSERT INTO car_images (car_id, image_url, image_type, is_primary) VALUES ($1, $2, $3, $4)', [
      carId,
      image.imageUrl,
      image.imageType,
      image.isPrimary,
    ])
  }

  await client.query('DELETE FROM car_features WHERE car_id = $1', [carId])
  if (car.featureIds.length) {
    await client.query(
      'INSERT INTO car_features (car_id, feature_id) SELECT $1, UNNEST($2::int[]) ON CONFLICT DO NOTHING',
      [carId, car.featureIds],
    )
  }
}

/** Saves a new car with its photos and features, all or nothing. Returns its id. */
export async function insertCar(car: CarInput): Promise<number> {
  return withTransaction(async (client) => {
    const placeholders = CAR_COLUMNS.map((_, index) => `$${index + 1}`).join(', ')
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO cars (${CAR_COLUMNS.join(', ')}) VALUES (${placeholders}) RETURNING id`,
      carValues(car),
    )
    await saveImagesAndFeatures(client, rows[0].id, car)
    return rows[0].id
  })
}

/** Updates a car with its photos and features, all or nothing. Returns false if no car has this id. */
export async function updateCarById(id: number, car: CarInput): Promise<boolean> {
  return withTransaction(async (client) => {
    const assignments = CAR_COLUMNS.map((column, index) => `${column} = $${index + 2}`).join(', ')
    const { rowCount } = await client.query(`UPDATE cars SET ${assignments} WHERE id = $1`, [id, ...carValues(car)])
    if (!rowCount) return false
    await saveImagesAndFeatures(client, id, car)
    return true
  })
}

export async function carHasBookings(id: number): Promise<boolean> {
  const { rowCount } = await pool.query('SELECT 1 FROM booking_items WHERE car_id = $1 LIMIT 1', [id])
  return (rowCount ?? 0) > 0
}

/**
 * Deletes a car with its maintenance records (photos and features are removed
 * automatically by ON DELETE CASCADE). Returns false if no car has this id.
 */
export async function deleteCarById(id: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query('DELETE FROM maintenance WHERE car_id = $1', [id])
    const { rowCount } = await client.query('DELETE FROM cars WHERE id = $1', [id])
    return (rowCount ?? 0) > 0
  })
}
