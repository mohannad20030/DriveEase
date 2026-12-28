import { apiRequest } from './client'
import type { Category } from '../types/car'

export type CategoryInput = Omit<Category, 'id'>

// Gets all the categories.
export function listCategories(): Promise<Category[]> {
  return apiRequest('/categories')
}

// Adds a new category.
export function createCategory(input: CategoryInput): Promise<Category> {
  return apiRequest('/categories', { method: 'POST', body: input })
}

// Updates a category.
export function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  return apiRequest(`/categories/${id}`, { method: 'PUT', body: input })
}

// Deletes a category.
export function deleteCategory(id: number): Promise<void> {
  return apiRequest(`/categories/${id}`, { method: 'DELETE' })
}
