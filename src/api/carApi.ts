import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { Availability, Car, CarFilters, CarInput } from '../types/car'
import { shrinkCarPhoto } from '../utils/shrinkPhoto'

/** Public catalogue. Customers only see Active cars; admins can pass status to see every car. */
export function listCars(filters: CarFilters = {}): Promise<Paginated<Car>> {
  return apiRequest('/cars', {
    query: { ...filters, featureIds: filters.featureIds?.length ? filters.featureIds : undefined },
  })
}

const MOST_CARS_PER_PAGE = 50

// Gets all the cars, one page after the other.
export async function listAllCars(): Promise<Car[]> {
  const cars: Car[] = []
  let page = 1
  let totalPages = 1

  while (page <= totalPages) {
    const result = await listCars({ status: 'All', sort: 'name', page, limit: MOST_CARS_PER_PAGE })
    cars.push(...result.data)
    totalPages = result.totalPages
    page = page + 1
  }

  return cars
}

// Gets one car.
export function getCar(id: number): Promise<Car> {
  return apiRequest(`/cars/${id}`)
}

// Asks if a car is free for these dates.
export function checkAvailability(carId: number, startDate: string, endDate: string): Promise<Availability> {
  return apiRequest(`/cars/${carId}/availability`, { query: { startDate, endDate } })
}

export interface BusyRange {
  startDate: string
  endDate: string
  reason: 'Booked' | 'Maintenance'
}

/** Upcoming periods when the car is not free, so customers can pick other dates. */
export function getCarSchedule(carId: number): Promise<BusyRange[]> {
  return apiRequest(`/cars/${carId}/schedule`)
}

// Adds a new car.
export function createCar(input: CarInput): Promise<Car> {
  return apiRequest('/cars', { method: 'POST', body: input })
}

// Updates a car.
export function updateCar(id: number, input: CarInput): Promise<Car> {
  return apiRequest(`/cars/${id}`, { method: 'PUT', body: input })
}

// Deletes a car.
export function deleteCar(id: number): Promise<void> {
  return apiRequest(`/cars/${id}`, { method: 'DELETE' })
}

// Makes the photo smaller, uploads it and returns its link.
export async function uploadCarPhoto(photo: File): Promise<string> {
  const form = new FormData()
  form.append('image', await shrinkCarPhoto(photo))

  const response = await apiRequest<{ imageUrl: string }>('/cars/images', { method: 'POST', body: form })
  return response.imageUrl
}
