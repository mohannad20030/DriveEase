import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { db, log, nextId, requireAdmin, save } from './mockDb'
import type { Feature } from '../types/car'

export type FeatureInput = Omit<Feature, 'id'>

export function listFeatures(): Promise<Feature[]> {
  if (USE_MOCKS) return mock(() => [...db().features].sort((a, b) => a.name.localeCompare(b.name)), 150)
  return apiRequest('/features')
}

function checkName(name: string, id?: number) {
  if (!name.trim()) throw new ApiError(400, 'Name is required.', { name: 'Required.' })
  if (db().features.some((f) => f.id !== id && f.name.toLowerCase() === name.trim().toLowerCase())) {
    throw new ApiError(409, 'A feature with this name already exists.', { name: 'Already exists.' })
  }
}

export function createFeature(input: FeatureInput): Promise<Feature> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      checkName(input.name)
      const feature = { id: nextId(), name: input.name.trim(), description: input.description?.trim() || null }
      db().features.push(feature)
      log(admin.id, 'Created feature', 'features', feature.id)
      save()
      return feature
    })
  return apiRequest('/features', { method: 'POST', body: input })
}

export function updateFeature(id: number, input: FeatureInput): Promise<Feature> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      checkName(input.name, id)
      const d = db()
      const feature = d.features.find((f) => f.id === id)
      if (!feature) throw new ApiError(404, 'Feature not found.')
      feature.name = input.name.trim()
      feature.description = input.description?.trim() || null
      d.cars.forEach((c) => c.features.forEach((cf) => cf.id === id && Object.assign(cf, feature)))
      log(admin.id, 'Updated feature', 'features', id)
      save()
      return feature
    })
  return apiRequest(`/features/${id}`, { method: 'PUT', body: input })
}

export function deleteFeature(id: number): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      d.features = d.features.filter((f) => f.id !== id)
      d.cars.forEach((c) => (c.features = c.features.filter((f) => f.id !== id)))
      log(admin.id, 'Deleted feature', 'features', id)
      save()
    })
  return apiRequest(`/features/${id}`, { method: 'DELETE' })
}
