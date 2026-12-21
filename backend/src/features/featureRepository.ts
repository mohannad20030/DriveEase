import { pool, withTransaction } from '../db/database.js'
import type { FeatureInput } from './featureValidation.js'

export interface Feature {
  id: number
  name: string
  description: string | null
}

export async function findAllFeatures(): Promise<Feature[]> {
  const result = await pool.query<Feature>('SELECT id, name, description FROM features ORDER BY name, id')
  return result.rows
}

export async function findFeatureByName(name: string): Promise<Feature | null> {
  const result = await pool.query<Feature>(
    'SELECT id, name, description FROM features WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [name],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

export async function insertFeature(input: FeatureInput): Promise<Feature> {
  const result = await pool.query<Feature>(
    'INSERT INTO features (name, description) VALUES ($1, $2) RETURNING id, name, description',
    [input.name, input.description],
  )
  return result.rows[0]
}

export async function updateFeatureById(id: number, input: FeatureInput): Promise<Feature | null> {
  const result = await pool.query<Feature>(
    'UPDATE features SET name = $2, description = $3 WHERE id = $1 RETURNING id, name, description',
    [id, input.name, input.description],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

export async function deleteFeatureById(id: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query('DELETE FROM car_features WHERE feature_id = $1', [id])
    const result = await client.query('DELETE FROM features WHERE id = $1', [id])
    return result.rowCount === 1
  })
}
