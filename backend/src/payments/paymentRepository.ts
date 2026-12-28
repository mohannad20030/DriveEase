import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'

export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded'

export type PaymentMethod = 'Card' | 'Cash on pickup' | 'Bank transfer'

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

export interface BookingToPay {
  bookingId: number
  cars: string
  startDate: Date
  totalAmount: number
}

export interface NewPayment {
  bookingId: number
  amount: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  transactionReference: string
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

// Gets one page of payments that match the filters, and counts how many match in total.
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

// Gets all the payments of one customer, the newest first.
export async function findPaymentsOfUser(userId: number): Promise<Payment[]> {
  const result = await pool.query<Payment>(
    `${ALL_PAYMENTS}
     WHERE bookings.user_id = $1
     ORDER BY payments.created_at DESC, payments.id DESC`,
    [userId],
  )
  return result.rows
}

// Gets the approved bookings of a customer that have no waiting or finished payment.
export async function findBookingsToPay(userId: number): Promise<BookingToPay[]> {
  const result = await pool.query<BookingToPay>(
    `SELECT
       bookings.id AS "bookingId",
       STRING_AGG(cars.brand || ' ' || cars.model, ', ' ORDER BY booking_items.id) AS cars,
       MIN(booking_items.start_date) AS "startDate",
       bookings.total_amount::float AS "totalAmount"
     FROM bookings
     JOIN booking_items ON booking_items.booking_id = bookings.id
     JOIN cars ON cars.id = booking_items.car_id
     WHERE bookings.user_id = $1
       AND bookings.booking_status = 'Approved'
       AND NOT EXISTS (
         SELECT 1 FROM payments
         WHERE payments.booking_id = bookings.id AND payment_status IN ('Pending', 'Paid')
       )
       AND NOT EXISTS (
         SELECT 1 FROM invoices
         WHERE invoices.booking_id = bookings.id AND invoice_status = 'Paid'
       )
     GROUP BY bookings.id
     ORDER BY "startDate", bookings.id`,
    [userId],
  )
  return result.rows
}

// Locks the booking while the customer pays, so it cannot be paid twice. Returns null if it is not theirs.
export async function lockBookingOfUser(
  client: PoolClient,
  bookingId: number,
  userId: number,
): Promise<{ bookingStatus: string; totalAmount: number } | null> {
  const result = await client.query<{ bookingStatus: string; totalAmount: number }>(
    `SELECT booking_status AS "bookingStatus", total_amount::float AS "totalAmount"
     FROM bookings
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [bookingId, userId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Checks if the booking already has a Pending or Paid payment, and returns its status.
export async function findOpenPaymentStatus(
  client: PoolClient,
  bookingId: number,
  ignoredPaymentId: number | null = null,
): Promise<PaymentStatus | null> {
  const result = await client.query<{ paymentStatus: PaymentStatus }>(
    `SELECT payment_status AS "paymentStatus" FROM payments
     WHERE booking_id = $1
       AND payment_status IN ('Pending', 'Paid')
       AND ($2::int IS NULL OR id <> $2)
     LIMIT 1`,
    [bookingId, ignoredPaymentId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].paymentStatus
}

// Checks if the invoice of the booking is already paid.
export async function invoiceIsPaid(client: PoolClient, bookingId: number): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM invoices WHERE booking_id = $1 AND invoice_status = 'Paid'`,
    [bookingId],
  )
  return result.rows.length > 0
}

// Saves a new payment and returns it.
export async function insertPayment(client: PoolClient, payment: NewPayment): Promise<Payment> {
  const inserted = await client.query<{ id: number }>(
    `INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_reference)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      payment.bookingId,
      payment.amount,
      payment.paymentMethod,
      payment.paymentStatus,
      payment.transactionReference,
    ],
  )

  const result = await client.query<Payment>(`${ALL_PAYMENTS} WHERE payments.id = $1`, [inserted.rows[0].id])
  return result.rows[0]
}

// Changes the invoice of a booking from one status to another, like Unpaid to Paid.
export async function changeInvoiceOfBooking(
  client: PoolClient,
  bookingId: number,
  oldStatus: 'Unpaid' | 'Paid',
  newStatus: 'Unpaid' | 'Paid',
): Promise<void> {
  await client.query(
    'UPDATE invoices SET invoice_status = $3 WHERE booking_id = $1 AND invoice_status = $2',
    [bookingId, oldStatus, newStatus],
  )
}

// Gets one payment, or null if it does not exist.
export async function findPaymentById(client: PoolClient, paymentId: number): Promise<Payment | null> {
  const result = await client.query<Payment>(`${ALL_PAYMENTS} WHERE payments.id = $1`, [paymentId])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Changes the status of a payment.
export async function updatePaymentStatus(
  client: PoolClient,
  paymentId: number,
  newStatus: PaymentStatus,
): Promise<void> {
  await client.query('UPDATE payments SET payment_status = $2 WHERE id = $1', [paymentId, newStatus])
}
