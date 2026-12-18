import { USE_MOCKS, apiRequest, mock } from './client'
import { db, includesText, paginate, requireAdmin, userName } from './mockDb'
import type { Paginated } from '../types/api'
import type { ActivityLog } from '../types/notification'

export interface ActivityQuery {
  page?: number
  limit?: number
  search?: string
  entity?: string
}

export function listActivityLogs(query: ActivityQuery): Promise<Paginated<ActivityLog>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const rows = db()
        .activityLogs.map((l) => ({ ...l, userName: userName(l.userId) }))
        .filter((l) => !query.entity || l.entity === query.entity)
        .filter((l) => includesText([l.userName, l.action, l.entity], query.search))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return paginate(rows, query.page, query.limit ?? 15)
    })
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
