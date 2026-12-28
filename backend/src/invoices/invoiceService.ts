import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { bookingHasAnotherInvoice, bookingHasInvoice, calculateBookingTotal, findInvoiceById, findInvoices, findInvoicesOfUser, insertInvoice, lockBookingStatus, updateInvoiceStatus, type Invoice, type InvoiceStatus, } from './invoiceRepository.js'
import type { ListInvoicesQuery } from './invoiceValidation.js'

const STATUSES_WITH_INVOICE = ['Approved', 'Completed']

// Gets the invoices of one customer.
export function getMyInvoices(userId: number): Promise<Invoice[]> {
  return findInvoicesOfUser(userId)
}

// Gets one page of invoices for the admin.
export async function listInvoices(query: ListInvoicesQuery): Promise<Paginated<Invoice>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findInvoices(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Creates the invoice of an approved booking. A booking can have only one invoice that is not cancelled.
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

// Creates an invoice in its own transaction, when the admin asks for it.
export function createInvoice(bookingId: number): Promise<Invoice> {
  return withTransaction((client) => generateInvoice(client, bookingId))
}

// Changes the status of an invoice, but never allows two open invoices for the same booking.
export function changeInvoiceStatus(invoiceId: number, newStatus: InvoiceStatus): Promise<Invoice> {
  return withTransaction(async (client) => {
    const invoice = await findInvoiceById(client, invoiceId)

    if (!invoice) {
      throw new HttpError(404, 'Invoice not found.')
    }

    const bookingStatus = await lockBookingStatus(client, invoice.bookingId)

    if (newStatus !== 'Cancelled' && bookingStatus === 'Cancelled') {
      throw new HttpError(409, 'This booking was cancelled, so its invoice cannot be opened again.')
    }
    if (newStatus !== 'Cancelled' && (await bookingHasAnotherInvoice(client, invoice))) {
      throw new HttpError(409, 'This booking already has another invoice.')
    }

    await updateInvoiceStatus(client, invoiceId, newStatus)
    return { ...invoice, invoiceStatus: newStatus }
  })
}
