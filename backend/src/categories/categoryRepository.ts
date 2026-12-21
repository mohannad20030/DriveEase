import { pool } from '../db/database.js'
import type { CategoryInput } from './categoryValidation.js'

export interface Category {
  id: number
  name: string
  description: string | null
}

export async function findAllCategories(): Promise<Category[]> {
  const result = await pool.query<Category>('SELECT id, name, description FROM categories ORDER BY name, id')
  return result.rows
}

export async function findCategoryByName(name: string): Promise<Category | null> {
  const result = await pool.query<Category>(
    'SELECT id, name, description FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [name],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

export async function insertCategory(input: CategoryInput): Promise<Category> {
  const result = await pool.query<Category>(
    'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING id, name, description',
    [input.name, input.description],
  )
  return result.rows[0]
}

export async function updateCategoryById(id: number, input: CategoryInput): Promise<Category | null> {
  const result = await pool.query<Category>(
    'UPDATE categories SET name = $2, description = $3 WHERE id = $1 RETURNING id, name, description',
    [id, input.name, input.description],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

export async function isCategoryUsedByCars(id: number): Promise<boolean> {
  const result = await pool.query('SELECT 1 FROM cars WHERE category_id = $1 LIMIT 1', [id])
  return result.rows.length > 0
}

export async function deleteCategoryById(id: number): Promise<boolean> {
  const result = await pool.query('DELETE FROM categories WHERE id = $1', [id])
  return result.rowCount === 1
}
