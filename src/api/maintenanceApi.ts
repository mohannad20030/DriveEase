import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { CarCalendar, Maintenance, MaintenanceInput, MaintenanceStatus } from '../types/maintenance'

export interface MaintenanceQuery {
  page?: number
  limit?: number
  status?: MaintenanceStatus | ''
  search?: string
}

// Gets one page of maintenance, for the admin.
export function listMaintenance(query: MaintenanceQuery): Promise<Paginated<Maintenance>> {
  return apiRequest('/maintenance', { query: { ...query } })
}

// Adds a new maintenance.
export function createMaintenance(input: MaintenanceInput): Promise<Maintenance> {
  return apiRequest('/maintenance', { method: 'POST', body: input })
}

// Updates a maintenance.
export function updateMaintenance(id: number, input: MaintenanceInput): Promise<Maintenance> {
  return apiRequest(`/maintenance/${id}`, { method: 'PUT', body: input })
}

// Deletes a maintenance.
export function deleteMaintenance(id: number): Promise<void> {
  return apiRequest(`/maintenance/${id}`, { method: 'DELETE' })
}

// Gets the bookings and the maintenance of one car.
export function getCarCalendar(carId: number): Promise<CarCalendar> {
  return apiRequest(`/maintenance/cars/${carId}/calendar`)
}
