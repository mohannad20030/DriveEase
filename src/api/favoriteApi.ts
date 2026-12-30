import type { Car } from '../types/car'
import { apiRequest } from './client'

// Gets the favorite cars of the logged-in customer.
export function listFavorites(): Promise<Car[]> {
  return apiRequest('/favorites')
}

// Adds a car to the favorites.
export function addFavorite(carId: number): Promise<void> {
  return apiRequest(`/favorites/${carId}`, { method: 'PUT' })
}

// Removes a car from the favorites.
export function removeFavorite(carId: number): Promise<void> {
  return apiRequest(`/favorites/${carId}`, { method: 'DELETE' })
}
