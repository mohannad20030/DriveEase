import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import {
  bookingHasInvoice,
  calculateBookingTotal,
  findInvoicesOfUser,
  insertInvoice,
  lockBookingStatus,
  type Invoice,
} from './invoiceRepository.js'

const STATUSES_WITH_INVOICE = ['Approved', 'Completed']

export function getMyInvoices(userId: number): Promise<Invoice[]> {
  return findInvoicesOfUser(userId)
}

export async function generateInvoice(client: PoolClient, bookingId: number): Promise<Invoice> {
  const bookingStatus = await lockBookingStatus(client, bookingId)

  if (!bookingStatus) {
    throw new HttpError(404, 'Booking not found.')
  }
  if (!STATUSES_WITH_INVOICE.includes(bookingStatus)) {
    throw new HttpError(409, 'Only an approved booking can have an invoice.')
  }
  if (await bookingHasInvoice(client, bookingId)) {
    throw new HttpError(409, 'This booking already has an invoice.')
  }

  const totalAmount = await calculateBookingTotal(client, bookingId)
  return insertInvoice(client, bookingId, totalAmount)
}

export function createInvoice(bookingId: number): Promise<Invoice> {
  return withTransaction((client) => generateInvoice(client, bookingId))
}
