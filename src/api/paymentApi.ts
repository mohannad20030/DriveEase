import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { BookingToPay, CreatePaymentInput, Payment, PaymentStatus } from '../types/payment'

export interface PaymentQuery {
  page?: number
  limit?: number
  status?: PaymentStatus | ''
  search?: string
}

// Gets the payments of the logged-in customer.
export function getMyPayments(): Promise<Payment[]> {
  return apiRequest('/payments/me')
}

// Gets the approved bookings that the customer still has to pay.
export function getBookingsToPay(): Promise<BookingToPay[]> {
  return apiRequest('/payments/me/to-pay')
}

// Pays for a booking. The card details are never sent.
export function payBooking(input: CreatePaymentInput): Promise<Payment> {
  return apiRequest('/payments', { method: 'POST', body: input })
}

// Gets one page of all the payments, for the admin.
export function listAllPayments(query: PaymentQuery): Promise<Paginated<Payment>> {
  return apiRequest('/payments', { query: { ...query } })
}

// Changes the status of a payment.
export function updatePaymentStatus(id: number, paymentStatus: PaymentStatus): Promise<Payment> {
  return apiRequest(`/payments/${id}/status`, { method: 'PATCH', body: { paymentStatus } })
}
