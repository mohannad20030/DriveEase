import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { changePaymentStatus, listPayments } from './paymentService.js'
import { changePaymentStatusSchema, listPaymentsQuerySchema, paymentIdParamsSchema } from './paymentValidation.js'

export async function getPayments(req: Request, res: Response) {
  const query = validate(listPaymentsQuerySchema, req.query)
  const payments = await listPayments(query)
  return res.json(payments)
}

export async function patchPaymentStatus(req: Request, res: Response) {
  const { id } = validate(paymentIdParamsSchema, req.params)
  const { paymentStatus } = validate(changePaymentStatusSchema, req.body)

  const payment = await changePaymentStatus(id, paymentStatus)
  return res.json(payment)
}
