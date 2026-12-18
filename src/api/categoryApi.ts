import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { db, log, nextId, requireAdmin, save } from './mockDb'
import type { Category } from '../types/car'

export type CategoryInput = Omit<Category, 'id'>

export function listCategories(): Promise<Category[]> {
  if (USE_MOCKS) return mock(() => [...db().categories].sort((a, b) => a.name.localeCompare(b.name)), 150)
  return apiRequest('/categories')
}

function checkName(name: string, id?: number) {
  if (!name.trim()) throw new ApiError(400, 'Name is required.', { name: 'Required.' })
  if (db().categories.some((c) => c.id !== id && c.name.toLowerCase() === name.trim().toLowerCase())) {
    throw new ApiError(409, 'A category with this name already exists.', { name: 'Already exists.' })
  }
}

export function createCategory(input: CategoryInput): Promise<Category> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      checkName(input.name)
      const category = { id: nextId(), name: input.name.trim(), description: input.description?.trim() || null }
      db().categories.push(category)
      log(admin.id, 'Created category', 'categories', category.id)
      save()
      return category
    })
  return apiRequest('/categories', { method: 'POST', body: input })
}

export function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      checkName(input.name, id)
      const category = db().categories.find((c) => c.id === id)
      if (!category) throw new ApiError(404, 'Category not found.')
      category.name = input.name.trim()
      category.description = input.description?.trim() || null
      log(admin.id, 'Updated category', 'categories', id)
      save()
      return category
    })
  return apiRequest(`/categories/${id}`, { method: 'PUT', body: input })
}

export function deleteCategory(id: number): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      if (d.cars.some((c) => c.categoryId === id)) {
        throw new ApiError(409, 'Cars still use this category. Move them to another category first.')
      }
      d.categories = d.categories.filter((c) => c.id !== id)
      log(admin.id, 'Deleted category', 'categories', id)
      save()
    })
  return apiRequest(`/categories/${id}`, { method: 'DELETE' })
}
