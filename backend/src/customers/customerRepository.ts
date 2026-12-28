import { PUBLIC_USER_COLUMNS, PUBLIC_USER_TABLES } from '../auth/publicUserSql.js'
import { pool, withTransaction } from '../db/database.js'
import type { AccountStatus, CustomerType, PublicUser } from '../types/auth.js'
import { toSearchPattern } from '../utils/search.js'

export interface CustomerFilters {
  search?: string
  status?: AccountStatus
  customerType?: CustomerType
  verified?: 'yes' | 'no'
}

export interface CustomerBooking {
  id: number
  bookingStatus: string
  totalAmount: number | null
  createdAt: Date
  cars: string
}

const ALL_CUSTOMERS = `
  SELECT ${PUBLIC_USER_COLUMNS}
  FROM ${PUBLIC_USER_TABLES}
  WHERE users.role = 'Customer'
`

const MATCHES_FILTERS = `
  WHERE ($1::text IS NULL OR "fullName" ILIKE $1 OR email ILIKE $1 OR phone ILIKE $1)
    AND ($2::text IS NULL OR "accountStatus" = $2)
    AND ($3::text IS NULL OR "customerType" = $3)
    AND ($4::boolean IS NULL OR "isVerified" = $4)
`

// Gets one page of customers that match the filters, and counts how many match in total.
export async function findCustomers(
  filters: CustomerFilters,
  limit: number,
  offset: number,
): Promise<{ rows: PublicUser[]; total: number }> {
  const filterValues = [
    filters.search ? toSearchPattern(filters.search) : null,
    filters.status ?? null,
    filters.customerType ?? null,
    filters.verified ? filters.verified === 'yes' : null,
  ]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (${ALL_CUSTOMERS}) AS customers ${MATCHES_FILTERS}`,
    filterValues,
  )

  const pageResult = await pool.query<PublicUser>(
    `SELECT * FROM (${ALL_CUSTOMERS}) AS customers
     ${MATCHES_FILTERS}
     ORDER BY "createdAt" DESC, id DESC
     LIMIT $5 OFFSET $6`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Gets one customer, or null if they do not exist.
export async function findCustomerById(id: number): Promise<PublicUser | null> {
  const result = await pool.query<PublicUser>(`${ALL_CUSTOMERS} AND users.id = $1`, [id])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Gets all the bookings of a customer, the newest first.
export async function findBookingsOfCustomer(customerId: number): Promise<CustomerBooking[]> {
  const result = await pool.query<CustomerBooking>(
    `SELECT
       bookings.id,
       bookings.booking_status AS "bookingStatus",
       bookings.total_amount::float AS "totalAmount",
       bookings.created_at AS "createdAt",
       COALESCE(STRING_AGG(cars.brand || ' ' || cars.model, ', ' ORDER BY booking_items.id), '') AS cars
     FROM bookings
     LEFT JOIN booking_items ON booking_items.booking_id = bookings.id
     LEFT JOIN cars ON cars.id = booking_items.car_id
     WHERE bookings.user_id = $1
     GROUP BY bookings.id
     ORDER BY bookings.created_at DESC, bookings.id DESC`,
    [customerId],
  )
  return result.rows
}

// Changes the account status and saves it in the activity logs, in one transaction.
export async function updateCustomerStatus(
  customerId: number,
  newStatus: AccountStatus,
  adminId: number,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const result = await client.query(
      `UPDATE users SET account_status = $2 WHERE id = $1 AND role = 'Customer'`,
      [customerId, newStatus],
    )
    if (result.rowCount === 0) return false

    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES ($1, $2, 'users', $3)`,
      [adminId, `ACCOUNT_${newStatus.toUpperCase()}`, customerId],
    )
    return true
  })
}
