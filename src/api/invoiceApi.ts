import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, includesText, log, paginate, requireAdmin, save, userName } from './mockDb'
import type { Paginated } from '../types/api'
import type { Invoice, InvoiceStatus } from '../types/invoice'

type RawInvoice = Omit<Invoice, 'customerName'>

function withCustomer(i: RawInvoice): Invoice {
  const booking = db().bookings.find((b) => b.id === i.bookingId)
  return { ...i, customerName: userName(booking?.userId ?? null) ?? 'Unknown' }
}

export interface InvoiceQuery {
  page?: number
  limit?: number
  status?: InvoiceStatus | ''
  search?: string
}

export function getMyInvoices(): Promise<Invoice[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      const mine = new Set(d.bookings.filter((b) => b.userId === user.id).map((b) => b.id))
      return d.invoices.filter((i) => mine.has(i.bookingId)).map(withCustomer).sort((a, b) => b.issueDate.localeCompare(a.issueDate))
    })
  return apiRequest('/invoices/me')
}

export function listAllInvoices(query: InvoiceQuery): Promise<Paginated<Invoice>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const rows = db()
        .invoices.map(withCustomer)
        .filter((i) => !query.status || i.invoiceStatus === query.status)
        .filter((i) => includesText([i.invoiceNumber, i.customerName, String(i.bookingId)], query.search))
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/invoices', { query: { ...query } })
}

export function updateInvoiceStatus(id: number, invoiceStatus: InvoiceStatus): Promise<Invoice> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const invoice = db().invoices.find((i) => i.id === id)
      if (!invoice) throw new ApiError(404, 'Invoice not found.')
      invoice.invoiceStatus = invoiceStatus
      log(admin.id, `Set invoice to ${invoiceStatus}`, 'invoices', id)
      save()
      return withCustomer(invoice)
    })
  return apiRequest(`/invoices/${id}/status`, { method: 'PATCH', body: { invoiceStatus } })
}
