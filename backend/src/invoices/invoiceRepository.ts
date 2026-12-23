import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export type InvoiceStatus = 'Unpaid' | 'Paid' | 'Cancelled'

export interface Invoice {
  id: number
  bookingId: number
  customerName: string
  invoiceNumber: string
  totalAmount: number
  issueDate: Date
  invoiceStatus: InvoiceStatus
}

const SELECT_INVOICE = `
  SELECT
    invoices.id,
    invoices.booking_id AS "bookingId",
    users.full_name AS "customerName",
    invoices.invoice_number AS "invoiceNumber",
    invoices.total_amount::float AS "totalAmount",
    invoices.issue_date AS "issueDate",
    invoices.invoice_status AS "invoiceStatus"
  FROM invoices
  JOIN bookings ON bookings.id = invoices.booking_id
  JOIN users ON users.id = bookings.user_id
`

export async function findInvoicesOfUser(userId: number): Promise<Invoice[]> {
  const result = await pool.query<Invoice>(
    `${SELECT_INVOICE}
     WHERE bookings.user_id = $1
     ORDER BY invoices.issue_date DESC, invoices.id DESC`,
    [userId],
  )
  return result.rows
}

export async function lockBookingStatus(client: PoolClient, bookingId: number): Promise<string | null> {
  const result = await client.query<{ bookingStatus: string }>(
    `SELECT booking_status AS "bookingStatus" FROM bookings WHERE id = $1 FOR UPDATE`,
    [bookingId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].bookingStatus
}

export async function bookingHasInvoice(client: PoolClient, bookingId: number): Promise<boolean> {
  const result = await client.query<{ hasInvoice: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM invoices
       WHERE booking_id = $1 AND invoice_status <> 'Cancelled'
     ) AS "hasInvoice"`,
    [bookingId],
  )
  return result.rows[0].hasInvoice
}

export async function calculateBookingTotal(client: PoolClient, bookingId: number): Promise<number> {
  const result = await client.query<{ total: number }>(
    `SELECT COALESCE(SUM(item_total), 0)::float AS total
     FROM booking_items
     WHERE booking_id = $1
       AND item_status IN ('Approved', 'Active', 'Completed')`,
    [bookingId],
  )
  return result.rows[0].total
}

export async function insertInvoice(client: PoolClient, bookingId: number, totalAmount: number): Promise<Invoice> {
  const nextId = await client.query<{ id: number }>(
    `SELECT nextval(pg_get_serial_sequence('invoices', 'id'))::int AS id`,
  )
  const id = nextId.rows[0].id
  const invoiceNumber = createInvoiceNumber(id)

  await client.query(
    `INSERT INTO invoices (id, booking_id, invoice_number, total_amount, invoice_status)
     VALUES ($1, $2, $3, $4, 'Unpaid')`,
    [id, bookingId, invoiceNumber, totalAmount],
  )

  const result = await client.query<Invoice>(`${SELECT_INVOICE} WHERE invoices.id = $1`, [id])
  return result.rows[0]
}

function createInvoiceNumber(invoiceId: number): string {
  const year = new Date().getFullYear()
  const sixDigits = String(invoiceId).padStart(6, '0')
  return `INV-${year}-${sixDigits}`
}
