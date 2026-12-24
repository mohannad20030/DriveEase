import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import {
  changePaymentStatus,
  getMyBookingsToPay,
  getMyPayments,
  listPayments,
  payBooking,
} from './paymentService.js'
import {
  changePaymentStatusSchema,
  createPaymentSchema,
  listPaymentsQuerySchema,
  paymentIdParamsSchema,
} from './paymentValidation.js'

function getUserId(req: Request): number {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user.id
}

export async function getPaymentsOfMe(req: Request, res: Response) {
  const payments = await getMyPayments(getUserId(req))
  return res.json(payments)
}

export async function getBookingsToPayOfMe(req: Request, res: Response) {
  const bookings = await getMyBookingsToPay(getUserId(req))
  return res.json(bookings)
}

export async function postPayment(req: Request, res: Response) {
  const input = validate(createPaymentSchema, req.body)
  const payment = await payBooking(getUserId(req), input)
  await logActivity(req.user?.id, 'PAYMENT_CREATED', 'payments', payment.id)
  return res.status(201).json(payment)
}

export async function getPayments(req: Request, res: Response) {
  const query = validate(listPaymentsQuerySchema, req.query)
  const payments = await listPayments(query)
  return res.json(payments)
}

export async function patchPaymentStatus(req: Request, res: Response) {
  const { id } = validate(paymentIdParamsSchema, req.params)
  const { paymentStatus } = validate(changePaymentStatusSchema, req.body)

  const payment = await changePaymentStatus(id, paymentStatus)
  await logActivity(req.user?.id, `PAYMENT_${paymentStatus.toUpperCase()}`, 'payments', id)
  return res.json(payment)
}
