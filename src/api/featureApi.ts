import { apiRequest } from './client'
import type { Feature } from '../types/car'

export type FeatureInput = Omit<Feature, 'id'>

export function listFeatures(): Promise<Feature[]> {
  return apiRequest('/features')
}

export function createFeature(input: FeatureInput): Promise<Feature> {
  return apiRequest('/features', { method: 'POST', body: input })
}

export function updateFeature(id: number, input: FeatureInput): Promise<Feature> {
  return apiRequest(`/features/${id}`, { method: 'PUT', body: input })
}

export function deleteFeature(id: number): Promise<void> {
  return apiRequest(`/features/${id}`, { method: 'DELETE' })
}
