import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, includesText, log, nextId, notify, now, paginate, requireAdmin, save, userName } from './mockDb'
import type { Paginated } from '../types/api'
import type { CreatePaymentInput, Payment, PaymentStatus } from '../types/payment'

type RawPayment = Omit<Payment, 'customerName'>

function withCustomer(p: RawPayment): Payment {
  const booking = db().bookings.find((b) => b.id === p.bookingId)
  return { ...p, customerName: userName(booking?.userId ?? null) ?? 'Unknown' }
}

export interface PaymentQuery {
  page?: number
  limit?: number
  status?: PaymentStatus | ''
  search?: string
}

export function getMyPayments(): Promise<Payment[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      const myBookings = new Set(d.bookings.filter((b) => b.userId === user.id).map((b) => b.id))
      return d.payments.filter((p) => myBookings.has(p.bookingId)).map(withCustomer).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    })
  return apiRequest('/payments/me')
}

/**
 * Records the payment for an approved booking. Card payments are marked Paid here
 * because the mock has no payment gateway; cash and bank transfers stay Pending
 * until an admin confirms them.
 */
export function payBooking(input: CreatePaymentInput): Promise<Payment> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      const booking = d.bookings.find((b) => b.id === input.bookingId && b.userId === user.id)
      if (!booking) throw new ApiError(404, 'Booking not found.')
      if (booking.bookingStatus !== 'Approved') throw new ApiError(400, 'You can only pay for approved bookings.')
      if (d.payments.some((p) => p.bookingId === booking.id && (p.paymentStatus === 'Paid' || p.paymentStatus === 'Pending'))) {
        throw new ApiError(409, 'This booking already has a payment.')
      }
      const status: PaymentStatus = input.paymentMethod === 'Card' ? 'Paid' : 'Pending'
      const payment: RawPayment = {
        id: nextId(),
        bookingId: booking.id,
        amount: booking.totalAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus: status,
        transactionReference: `TXN-${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
        createdAt: now(),
      }
      d.payments.push(payment)
      if (status === 'Paid') {
        const invoice = d.invoices.find((i) => i.bookingId === booking.id)
        if (invoice) invoice.invoiceStatus = 'Paid'
      }
      notify(
        user.id,
        status === 'Paid' ? 'Payment received' : 'Payment recorded',
        status === 'Paid'
          ? `We received your payment for booking #${booking.id}.`
          : `Your ${input.paymentMethod.toLowerCase()} payment for booking #${booking.id} will be confirmed by our team.`,
      )
      log(user.id, `Paid booking (${input.paymentMethod})`, 'payments', payment.id)
      save()
      return withCustomer(payment)
    }, 700)
  return apiRequest('/payments', { method: 'POST', body: input })
}

export function listAllPayments(query: PaymentQuery): Promise<Paginated<Payment>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const rows = db()
        .payments.map(withCustomer)
        .filter((p) => !query.status || p.paymentStatus === query.status)
        .filter((p) => includesText([p.customerName, p.transactionReference, String(p.bookingId)], query.search))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/payments', { query: { ...query } })
}

export function updatePaymentStatus(id: number, paymentStatus: PaymentStatus): Promise<Payment> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      const payment = d.payments.find((p) => p.id === id)
      if (!payment) throw new ApiError(404, 'Payment not found.')
      payment.paymentStatus = paymentStatus
      const invoice = d.invoices.find((i) => i.bookingId === payment.bookingId)
      if (invoice && paymentStatus === 'Paid') invoice.invoiceStatus = 'Paid'
      if (invoice && paymentStatus === 'Refunded') invoice.invoiceStatus = 'Cancelled'
      const booking = d.bookings.find((b) => b.id === payment.bookingId)
      if (booking) notify(booking.userId, `Payment ${paymentStatus.toLowerCase()}`, `Your payment for booking #${booking.id} is now ${paymentStatus.toLowerCase()}.`)
      log(admin.id, `Set payment to ${paymentStatus}`, 'payments', id)
      save()
      return withCustomer(payment)
    })
  return apiRequest(`/payments/${id}/status`, { method: 'PATCH', body: { paymentStatus } })
}
