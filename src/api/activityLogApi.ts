import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { ActivityLog } from '../types/notification'

export interface ActivityQuery {
  page?: number
  limit?: number
  search?: string
  entity?: string
  date?: string
}

// Gets one page of activities for the admin.
export function listActivityLogs(query: ActivityQuery): Promise<Paginated<ActivityLog>> {
  return apiRequest('/activity-logs', { query: { ...query } })
}

export const LOG_ENTITIES = [
  'users',
  'user_documents',
  'company_documents',
  'companies',
  'company_members',
  'cars',
  'categories',
  'features',
  'bookings',
  'booking_items',
  'booking_locations',
  'maintenance',
  'payments',
  'invoices',
]
