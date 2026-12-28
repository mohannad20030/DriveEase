import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { Invoice, InvoiceStatus } from '../types/invoice'

export interface InvoiceQuery {
  page?: number
  limit?: number
  status?: InvoiceStatus | ''
  search?: string
}

// Gets the invoices of the logged-in customer.
export function getMyInvoices(): Promise<Invoice[]> {
  return apiRequest('/invoices/me')
}

// Gets one page of all the invoices, for the admin.
export function listAllInvoices(query: InvoiceQuery): Promise<Paginated<Invoice>> {
  return apiRequest('/invoices', { query: { ...query } })
}

// Changes the status of an invoice.
export function updateInvoiceStatus(id: number, invoiceStatus: InvoiceStatus): Promise<Invoice> {
  return apiRequest(`/invoices/${id}/status`, { method: 'PATCH', body: { invoiceStatus } })
}
