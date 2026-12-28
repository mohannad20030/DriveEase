import { randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { lockBookingStatus } from '../invoices/invoiceRepository.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { changeInvoiceOfBooking, findBookingsToPay, findOpenPaymentStatus, findPaymentById, findPayments, findPaymentsOfUser, insertPayment, invoiceIsPaid, lockBookingOfUser, updatePaymentStatus, type BookingToPay, type Payment, type PaymentStatus, } from './paymentRepository.js'
import type { CreatePaymentInput, ListPaymentsQuery } from './paymentValidation.js'

// Gets one page of payments for the admin.
export async function listPayments(query: ListPaymentsQuery): Promise<Paginated<Payment>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findPayments(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Gets the payments of one customer.
export function getMyPayments(userId: number): Promise<Payment[]> {
  return findPaymentsOfUser(userId)
}

// Gets the bookings that this customer still has to pay.
export function getMyBookingsToPay(userId: number): Promise<BookingToPay[]> {
  return findBookingsToPay(userId)
}

// Pays for an approved booking. A card is Paid at once. Cash and bank transfer stay Pending until the admin
// confirms them.
export function payBooking(userId: number, input: CreatePaymentInput): Promise<Payment> {
  const { bookingId, paymentMethod, transferReference } = input

  return withTransaction(async (client) => {
    const booking = await lockBookingOfUser(client, bookingId, userId)

    if (!booking) {
      throw new HttpError(404, 'Booking not found.')
    }
    if (booking.bookingStatus !== 'Approved') {
      throw new HttpError(409, 'You can only pay for an approved booking.')
    }
    await checkBookingIsNotPaid(client, bookingId)

    const isPaidNow = paymentMethod === 'Card'
    const isBankTransfer = paymentMethod === 'Bank transfer'
    const payment = await insertPayment(client, {
      bookingId,
      amount: booking.totalAmount,
      paymentMethod,
      paymentStatus: isPaidNow ? 'Paid' : 'Pending',
      transactionReference: isBankTransfer && transferReference ? transferReference : createTransactionReference(),
    })

    if (isPaidNow) {
      await changeInvoiceOfBooking(client, bookingId, 'Unpaid', 'Paid')
    }

    await notify(
      userId,
      'Payment recorded',
      `Your payment for booking #${bookingId} was recorded with status ${payment.paymentStatus}.`,
      client,
    )
    return payment
  })
}

// The admin confirms or refunds a payment, and the invoice changes with it.
export function changePaymentStatus(paymentId: number, newStatus: PaymentStatus): Promise<Payment> {
  return withTransaction(async (client) => {
    const { bookingId } = await getPayment(client, paymentId)
    const bookingStatus = await lockBookingStatus(client, bookingId)

    const payment = await getPayment(client, paymentId)
    const oldStatus = payment.paymentStatus

    const wasPaid = oldStatus === 'Paid' || oldStatus === 'Refunded'
    if (newStatus === 'Refunded' && !wasPaid) {
      throw new HttpError(409, 'Only a paid payment can be refunded.')
    }

    const willBeOpen = newStatus === 'Pending' || newStatus === 'Paid'
    if (willBeOpen && bookingStatus === 'Cancelled') {
      throw new HttpError(409, 'This booking was cancelled, so it cannot be paid.')
    }
    if (willBeOpen && (await findOpenPaymentStatus(client, bookingId, paymentId))) {
      throw new HttpError(409, 'This booking already has another payment.')
    }

    await updatePaymentStatus(client, paymentId, newStatus)

    if (newStatus === 'Paid') {
      await changeInvoiceOfBooking(client, bookingId, 'Unpaid', 'Paid')
    } else if (oldStatus === 'Paid') {
      await changeInvoiceOfBooking(client, bookingId, 'Paid', 'Unpaid')
    }

    return { ...payment, paymentStatus: newStatus }
  })
}

// Gets a payment, or sends 404 if it does not exist.
async function getPayment(client: PoolClient, paymentId: number): Promise<Payment> {
  const payment = await findPaymentById(client, paymentId)
  if (!payment) {
    throw new HttpError(404, 'Payment not found.')
  }
  return payment
}

// Stops with 409 if the booking is already paid or its payment is waiting for the admin.
async function checkBookingIsNotPaid(client: PoolClient, bookingId: number): Promise<void> {
  const openPaymentStatus = await findOpenPaymentStatus(client, bookingId)

  if (openPaymentStatus === 'Pending') {
    throw new HttpError(409, 'Your payment is already waiting for our confirmation.')
  }
  if (openPaymentStatus === 'Paid' || (await invoiceIsPaid(client, bookingId))) {
    throw new HttpError(409, 'This booking is already paid.')
  }
}

// Makes a random payment reference, for example PAY-2026-A1B2C3D4E5.
function createTransactionReference(): string {
  const year = new Date().getFullYear()
  const randomCode = randomBytes(5).toString('hex').toUpperCase()
  return `PAY-${year}-${randomCode}`
}
