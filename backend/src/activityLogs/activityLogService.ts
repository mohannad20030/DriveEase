import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { findActivityLogs, insertActivityLog, type ActivityLog } from './activityLogRepository.js'
import type { ListActivityLogsQuery } from './activityLogValidation.js'

export async function logActivity(
  userId: number | undefined,
  action: string,
  entity: string,
  entityId: number,
): Promise<void> {
  try {
    await insertActivityLog(userId ?? null, action, entity, entityId)
  } catch (error) {
    console.error(`Could not save the activity "${action}".`, error)
  }
}

export async function listActivityLogs(query: ListActivityLogsQuery): Promise<Paginated<ActivityLog>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findActivityLogs(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}
