import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export interface CarPhoto {
  image: Buffer
  mimeType: string
}

// Saves an uploaded photo in the database and returns its id.
export async function insertCarPhoto(photo: CarPhoto): Promise<string> {
  const result = await pool.query<{ id: string }>(
    'INSERT INTO uploaded_car_photos (image, mime_type) VALUES ($1, $2) RETURNING id',
    [photo.image, photo.mimeType],
  )
  return result.rows[0].id
}

// Gets one uploaded photo, or null if it does not exist.
export async function findCarPhotoById(id: string): Promise<CarPhoto | null> {
  const result = await pool.query<CarPhoto>(
    'SELECT image, mime_type AS "mimeType" FROM uploaded_car_photos WHERE id = $1',
    [id],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Deletes uploaded photos that are older than one day and not used by any car.
export async function deleteUnusedCarPhotos(client: PoolClient): Promise<void> {
  await client.query(`
    DELETE FROM uploaded_car_photos
    WHERE created_at < NOW() - INTERVAL '1 day'
      AND NOT EXISTS (
        SELECT 1 FROM car_images
        WHERE car_images.image_url = '/api/cars/photos/' || uploaded_car_photos.id
      )
  `)
}
