import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { CarCalendar, Maintenance, MaintenanceInput, MaintenanceStatus } from '../types/maintenance'

export interface MaintenanceQuery {
  page?: number
  limit?: number
  status?: MaintenanceStatus | ''
  search?: string
}

export function listMaintenance(query: MaintenanceQuery): Promise<Paginated<Maintenance>> {
  return apiRequest('/maintenance', { query: { ...query } })
}

export function createMaintenance(input: MaintenanceInput): Promise<Maintenance> {
  return apiRequest('/maintenance', { method: 'POST', body: input })
}

export function updateMaintenance(id: number, input: MaintenanceInput): Promise<Maintenance> {
  return apiRequest(`/maintenance/${id}`, { method: 'PUT', body: input })
}

export function deleteMaintenance(id: number): Promise<void> {
  return apiRequest(`/maintenance/${id}`, { method: 'DELETE' })
}

export function getCarCalendar(carId: number): Promise<CarCalendar> {
  return apiRequest(`/maintenance/cars/${carId}/calendar`)
}
