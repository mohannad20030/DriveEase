import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'

export interface ActivityLog {
  id: number
  userId: number | null
  userName: string | null
  action: string
  entity: string | null
  entityId: number | null
  createdAt: Date
}

export interface ActivityLogFilters {
  search?: string
  entity?: string
  date?: string
}

const FROM_LOGS = `
  FROM activity_logs
  LEFT JOIN users ON users.id = activity_logs.user_id
`

const MATCHES_FILTERS = `
  WHERE (
      $1::text IS NULL
      OR users.full_name ILIKE $1
      OR REPLACE(activity_logs.action, '_', ' ') ILIKE $1
    )
    AND ($2::text IS NULL OR activity_logs.entity = $2)
    AND ($3::date IS NULL OR (activity_logs.created_at AT TIME ZONE 'Asia/Beirut')::date = $3)
`

// Saves one activity in the database: who did it, what they did, and on what.
export async function insertActivityLog(
  userId: number | null,
  action: string,
  entity: string,
  entityId: number,
): Promise<void> {
  await pool.query('INSERT INTO activity_logs (user_id, action, entity, entity_id) VALUES ($1, $2, $3, $4)', [
    userId,
    action,
    entity,
    entityId,
  ])
}

// Gets one page of activities that match the filters, and counts how many match in total.
export async function findActivityLogs(
  filters: ActivityLogFilters,
  limit: number,
  offset: number,
): Promise<{ rows: ActivityLog[]; total: number }> {
  const filterValues = [
    filters.search ? toSearchPattern(filters.search) : null,
    filters.entity ?? null,
    filters.date ?? null,
  ]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${FROM_LOGS} ${MATCHES_FILTERS}`,
    filterValues,
  )

  const pageResult = await pool.query<ActivityLog>(
    `SELECT
       activity_logs.id,
       activity_logs.user_id AS "userId",
       users.full_name AS "userName",
       activity_logs.action,
       activity_logs.entity,
       activity_logs.entity_id AS "entityId",
       activity_logs.created_at AS "createdAt"
     ${FROM_LOGS}
     ${MATCHES_FILTERS}
     ORDER BY activity_logs.created_at DESC, activity_logs.id DESC
     LIMIT $4 OFFSET $5`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}
