import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export interface CompanyBookingRow {
  id: number
  userId: number
  companyId: number | null
  bookingStatus: string
  totalAmount: string | null
  createdAt: Date | string
  holdExpiresAt: Date | string | null
}

export interface CompanyPaymentRow {
  id: number
  bookingId: number
  companyId: number | null
  amount: string
  paymentMethod: string | null
  paymentStatus: string
  transactionReference: string | null
  createdAt: Date | string
}

export interface CompanyInvoiceRow {
  id: number
  bookingId: number
  companyId: number | null
  invoiceNumber: string
  totalAmount: string
  issueDate: Date | string
  invoiceStatus: string
}

// Gets all the bookings of a company, the newest first.
export async function listBookingsByCompanyId(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyBookingRow[]> {
  const { rows } = await client.query<CompanyBookingRow>(
    `SELECT id,
            user_id AS "userId",
            company_id AS "companyId",
            booking_status AS "bookingStatus",
            total_amount AS "totalAmount",
            created_at AS "createdAt",
            hold_expires_at AS "holdExpiresAt"
     FROM bookings
     WHERE company_id = $1
     ORDER BY created_at DESC, id DESC`,
    [companyId],
  )
  return rows
}

// Gets all the payments of a company, the newest first.
export async function listPaymentsByCompanyId(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyPaymentRow[]> {
  const { rows } = await client.query<CompanyPaymentRow>(
    `SELECT p.id,
            p.booking_id AS "bookingId",
            b.company_id AS "companyId",
            p.amount,
            p.payment_method AS "paymentMethod",
            p.payment_status AS "paymentStatus",
            p.transaction_reference AS "transactionReference",
            p.created_at AS "createdAt"
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     WHERE b.company_id = $1
     ORDER BY p.created_at DESC, p.id DESC`,
    [companyId],
  )
  return rows
}

// Gets all the invoices of a company, the newest first.
export async function listInvoicesByCompanyId(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyInvoiceRow[]> {
  const { rows } = await client.query<CompanyInvoiceRow>(
    `SELECT i.id,
            i.booking_id AS "bookingId",
            b.company_id AS "companyId",
            i.invoice_number AS "invoiceNumber",
            i.total_amount AS "totalAmount",
            i.issue_date AS "issueDate",
            i.invoice_status AS "invoiceStatus"
     FROM invoices i
     JOIN bookings b ON b.id = i.booking_id
     WHERE b.company_id = $1
     ORDER BY i.issue_date DESC, i.id DESC`,
    [companyId],
  )
  return rows
}