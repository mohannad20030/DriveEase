import { pool } from '../db/database.js'
import type { CarSort } from './carService.js'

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

export async function findCarsByStatus(options: {
  status: string
  sort: CarSort
  limit: number
  offset: number
}): Promise<{ rows: CarRow[]; total: number }> {
  const { status, sort, limit, offset } = options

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
     WHERE c.car_status = $1
     ORDER BY ${ORDER_BY[sort]}
     LIMIT $2 OFFSET $3`,
    [status, limit, offset],
  )
  const countQuery = pool.query<{ total: string }>('SELECT COUNT(*) AS total FROM cars WHERE car_status = $1', [status])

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
