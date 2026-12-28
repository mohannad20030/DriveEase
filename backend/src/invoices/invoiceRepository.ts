import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'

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

export interface InvoiceFilters {
  search?: string
  status?: InvoiceStatus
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

const MATCHES_FILTERS = `
  WHERE (
      $1::text IS NULL
      OR "customerName" ILIKE $1
      OR '#' || "bookingId" ILIKE $1
      OR "invoiceNumber" ILIKE $1
    )
    AND ($2::text IS NULL OR "invoiceStatus" = $2)
`

// Gets one page of invoices that match the filters, and counts how many match in total.
export async function findInvoices(
  filters: InvoiceFilters,
  limit: number,
  offset: number,
): Promise<{ rows: Invoice[]; total: number }> {
  const filterValues = [filters.search ? toSearchPattern(filters.search) : null, filters.status ?? null]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (${SELECT_INVOICE}) AS invoices ${MATCHES_FILTERS}`,
    filterValues,
  )

  const pageResult = await pool.query<Invoice>(
    `SELECT * FROM (${SELECT_INVOICE}) AS invoices
     ${MATCHES_FILTERS}
     ORDER BY "issueDate" DESC, id DESC
     LIMIT $3 OFFSET $4`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Gets one invoice, or null if it does not exist.
export async function findInvoiceById(client: PoolClient, invoiceId: number): Promise<Invoice | null> {
  const result = await client.query<Invoice>(`${SELECT_INVOICE} WHERE invoices.id = $1`, [invoiceId])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Checks if the booking has a different invoice that is not cancelled.
export async function bookingHasAnotherInvoice(client: PoolClient, invoice: Invoice): Promise<boolean> {
  const result = await client.query<{ hasAnotherInvoice: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM invoices
       WHERE booking_id = $1 AND id <> $2 AND invoice_status <> 'Cancelled'
     ) AS "hasAnotherInvoice"`,
    [invoice.bookingId, invoice.id],
  )
  return result.rows[0].hasAnotherInvoice
}

// Changes the status of an invoice.
export async function updateInvoiceStatus(
  client: PoolClient,
  invoiceId: number,
  newStatus: InvoiceStatus,
): Promise<void> {
  await client.query('UPDATE invoices SET invoice_status = $2 WHERE id = $1', [invoiceId, newStatus])
}

// Gets all the invoices of one customer, the newest first.
export async function findInvoicesOfUser(userId: number): Promise<Invoice[]> {
  const result = await pool.query<Invoice>(
    `${SELECT_INVOICE}
     WHERE bookings.user_id = $1
     ORDER BY invoices.issue_date DESC, invoices.id DESC`,
    [userId],
  )
  return result.rows
}

// Locks the booking, so nobody else can change it now, and returns its status.
export async function lockBookingStatus(client: PoolClient, bookingId: number): Promise<string | null> {
  const result = await client.query<{ bookingStatus: string }>(
    `SELECT booking_status AS "bookingStatus" FROM bookings WHERE id = $1 FOR UPDATE`,
    [bookingId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].bookingStatus
}

// Checks if the booking already has an invoice that is not cancelled.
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

// Adds up the prices of all the approved cars in the booking.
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

// Saves a new invoice with the status Unpaid.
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

// Makes the invoice number, for example INV-2026-000005.
function createInvoiceNumber(invoiceId: number): string {
  const year = new Date().getFullYear()
  const sixDigits = String(invoiceId).padStart(6, '0')
  return `INV-${year}-${sixDigits}`
}
