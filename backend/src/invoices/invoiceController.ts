import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { createInvoice, getMyInvoices } from './invoiceService.js'
import { createInvoiceSchema } from './invoiceValidation.js'

export async function getInvoicesOfMe(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const invoices = await getMyInvoices(req.user.id)
  return res.json(invoices)
}

export async function postInvoice(req: Request, res: Response) {
  const { bookingId } = validate(createInvoiceSchema, req.body)
  const invoice = await createInvoice(bookingId)
  return res.status(201).json(invoice)
}
