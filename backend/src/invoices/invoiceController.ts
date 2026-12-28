import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { changeInvoiceStatus, createInvoice, getMyInvoices, listInvoices } from './invoiceService.js'
import {
  changeInvoiceStatusSchema,
  createInvoiceSchema,
  invoiceIdParamsSchema,
  listInvoicesQuerySchema,
} from './invoiceValidation.js'

// Sends the invoices of the logged-in customer.
export async function getInvoicesOfMe(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const invoices = await getMyInvoices(req.user.id)
  return res.json(invoices)
}

// Sends the list of all invoices to the admin, page by page.
export async function getInvoices(req: Request, res: Response) {
  const query = validate(listInvoicesQuerySchema, req.query)
  const invoices = await listInvoices(query)
  return res.json(invoices)
}

// The admin changes the status of an invoice. This is also saved in the activity logs.
export async function patchInvoiceStatus(req: Request, res: Response) {
  const { id } = validate(invoiceIdParamsSchema, req.params)
  const { invoiceStatus } = validate(changeInvoiceStatusSchema, req.body)

  const invoice = await changeInvoiceStatus(id, invoiceStatus)
  await logActivity(req.user?.id, `INVOICE_${invoiceStatus.toUpperCase()}`, 'invoices', id)
  return res.json(invoice)
}

// The admin creates an invoice for a booking. Sends 201 (created).
export async function postInvoice(req: Request, res: Response) {
  const { bookingId } = validate(createInvoiceSchema, req.body)
  const invoice = await createInvoice(bookingId)
  return res.status(201).json(invoice)
}
