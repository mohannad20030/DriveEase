import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { BookingToPay, CreatePaymentInput, Payment, PaymentStatus } from '../types/payment'

export interface PaymentQuery {
  page?: number
  limit?: number
  status?: PaymentStatus | ''
  search?: string
}

export function getMyPayments(): Promise<Payment[]> {
  return apiRequest('/payments/me')
}

export function getBookingsToPay(): Promise<BookingToPay[]> {
  return apiRequest('/payments/me/to-pay')
}

export function payBooking(input: CreatePaymentInput): Promise<Payment> {
  return apiRequest('/payments', { method: 'POST', body: input })
}

export function listAllPayments(query: PaymentQuery): Promise<Paginated<Payment>> {
  return apiRequest('/payments', { query: { ...query } })
}

export function updatePaymentStatus(id: number, paymentStatus: PaymentStatus): Promise<Payment> {
  return apiRequest(`/payments/${id}/status`, { method: 'PATCH', body: { paymentStatus } })
}
