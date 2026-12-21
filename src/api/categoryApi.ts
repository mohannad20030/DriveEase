import { apiRequest } from './client'
import type { Category } from '../types/car'

export type CategoryInput = Omit<Category, 'id'>

export function listCategories(): Promise<Category[]> {
  return apiRequest('/categories')
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return apiRequest('/categories', { method: 'POST', body: input })
}

export function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  return apiRequest(`/categories/${id}`, { method: 'PUT', body: input })
}

export function deleteCategory(id: number): Promise<void> {
  return apiRequest(`/categories/${id}`, { method: 'DELETE' })
}
