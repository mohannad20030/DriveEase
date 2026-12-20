import { pool } from '../db/database.js'
import type { CategoryInput } from './categoryValidation.js'

export interface Category {
  id: number
  name: string
  description: string | null
}

export async function findAllCategories(): Promise<Category[]> {
  const { rows } = await pool.query<Category>('SELECT id, name, description FROM categories ORDER BY name, id')
  return rows
}

/** Finds a category whose name matches, ignoring capital letters. */
export async function findCategoryByName(name: string): Promise<Category | null> {
  const { rows } = await pool.query<Category>(
    'SELECT id, name, description FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1',
    [name],
  )
  return rows[0] ?? null
}

export async function insertCategory(input: CategoryInput): Promise<Category> {
  const { rows } = await pool.query<Category>(
    'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING id, name, description',
    [input.name, input.description],
  )
  return rows[0]
}

/** Returns null when no category has this id. */
export async function updateCategoryById(id: number, input: CategoryInput): Promise<Category | null> {
  const { rows } = await pool.query<Category>(
    'UPDATE categories SET name = $2, description = $3 WHERE id = $1 RETURNING id, name, description',
    [id, input.name, input.description],
  )
  return rows[0] ?? null
}

export async function isCategoryUsedByCars(id: number): Promise<boolean> {
  const { rowCount } = await pool.query('SELECT 1 FROM cars WHERE category_id = $1 LIMIT 1', [id])
  return (rowCount ?? 0) > 0
}

/** Returns false when no category has this id. */
export async function deleteCategoryById(id: number): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM categories WHERE id = $1', [id])
  return (rowCount ?? 0) > 0
}
