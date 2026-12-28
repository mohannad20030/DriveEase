import { apiRequest } from './client'
import type { Feature } from '../types/car'

export type FeatureInput = Omit<Feature, 'id'>

// Gets all the features.
export function listFeatures(): Promise<Feature[]> {
  return apiRequest('/features')
}

// Adds a new feature.
export function createFeature(input: FeatureInput): Promise<Feature> {
  return apiRequest('/features', { method: 'POST', body: input })
}

// Updates a feature.
export function updateFeature(id: number, input: FeatureInput): Promise<Feature> {
  return apiRequest(`/features/${id}`, { method: 'PUT', body: input })
}

// Deletes a feature.
export function deleteFeature(id: number): Promise<void> {
  return apiRequest(`/features/${id}`, { method: 'DELETE' })
}
