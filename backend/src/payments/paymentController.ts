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

// Returns the id of the logged-in user, or sends 401 if nobody is logged in.
function getUserId(req: Request): number {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user.id
}

// Sends the payments of the logged-in customer.
export async function getPaymentsOfMe(req: Request, res: Response) {
  const payments = await getMyPayments(getUserId(req))
  return res.json(payments)
}

// Sends the approved bookings that the customer still has to pay.
export async function getBookingsToPayOfMe(req: Request, res: Response) {
  const bookings = await getMyBookingsToPay(getUserId(req))
  return res.json(bookings)
}

// Checks the input, pays for a booking and saves it in the activity logs. Sends 201 (created).
export async function postPayment(req: Request, res: Response) {
  const input = validate(createPaymentSchema, req.body)
  const payment = await payBooking(getUserId(req), input)
  await logActivity(req.user?.id, 'PAYMENT_CREATED', 'payments', payment.id)
  return res.status(201).json(payment)
}

// Sends the list of all payments to the admin, page by page.
export async function getPayments(req: Request, res: Response) {
  const query = validate(listPaymentsQuerySchema, req.query)
  const payments = await listPayments(query)
  return res.json(payments)
}

// The admin changes the status of a payment, for example to Paid or Refunded.
export async function patchPaymentStatus(req: Request, res: Response) {
  const { id } = validate(paymentIdParamsSchema, req.params)
  const { paymentStatus } = validate(changePaymentStatusSchema, req.body)

  const payment = await changePaymentStatus(id, paymentStatus)
  await logActivity(req.user?.id, `PAYMENT_${paymentStatus.toUpperCase()}`, 'payments', id)
  return res.json(payment)
}
