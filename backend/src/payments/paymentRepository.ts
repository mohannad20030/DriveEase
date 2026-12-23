import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'

export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded'

export interface Payment {
  id: number
  bookingId: number
  customerName: string
  amount: number
  paymentMethod: string | null
  paymentStatus: PaymentStatus
  transactionReference: string | null
  createdAt: Date
}

export interface PaymentFilters {
  search?: string
  status?: PaymentStatus
}

const ALL_PAYMENTS = `
  SELECT
    payments.id,
    payments.booking_id AS "bookingId",
    users.full_name AS "customerName",
    payments.amount::float AS amount,
    payments.payment_method AS "paymentMethod",
    payments.payment_status AS "paymentStatus",
    payments.transaction_reference AS "transactionReference",
    payments.created_at AS "createdAt"
  FROM payments
  JOIN bookings ON bookings.id = payments.booking_id
  JOIN users ON users.id = bookings.user_id
`

const MATCHES_FILTERS = `
  WHERE (
      $1::text IS NULL
      OR "customerName" ILIKE $1
      OR '#' || "bookingId" ILIKE $1
      OR "transactionReference" ILIKE $1
    )
    AND ($2::text IS NULL OR "paymentStatus" = $2)
`

export async function findPayments(
  filters: PaymentFilters,
  limit: number,
  offset: number,
): Promise<{ rows: Payment[]; total: number }> {
  const filterValues = [filters.search ? toSearchPattern(filters.search) : null, filters.status ?? null]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (${ALL_PAYMENTS}) AS payments ${MATCHES_FILTERS}`,
    filterValues,
  )

  const pageResult = await pool.query<Payment>(
    `SELECT * FROM (${ALL_PAYMENTS}) AS payments
     ${MATCHES_FILTERS}
     ORDER BY "createdAt" DESC, id DESC
     LIMIT $3 OFFSET $4`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

export async function lockPaymentStatus(client: PoolClient, paymentId: number): Promise<PaymentStatus | null> {
  const result = await client.query<{ paymentStatus: PaymentStatus }>(
    `SELECT payment_status AS "paymentStatus" FROM payments WHERE id = $1 FOR UPDATE`,
    [paymentId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].paymentStatus
}

export async function updatePaymentStatus(
  client: PoolClient,
  paymentId: number,
  newStatus: PaymentStatus,
): Promise<Payment> {
  await client.query('UPDATE payments SET payment_status = $2 WHERE id = $1', [paymentId, newStatus])

  const result = await client.query<Payment>(`${ALL_PAYMENTS} WHERE payments.id = $1`, [paymentId])
  return result.rows[0]
}
