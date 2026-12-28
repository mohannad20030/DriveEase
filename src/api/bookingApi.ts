import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { Booking, BookingStatus, BookingStep, CreateBookingInput, DeliveryRow, DeliveryStatus, ItemStatus, ReviewBookingInput, } from '../types/booking'

export interface BookingQuery {
  page?: number
  limit?: number
  status?: BookingStatus | ''
  step?: BookingStep | ''
  search?: string
}

// Sends a new booking.
export function createBooking(input: CreateBookingInput): Promise<{ id: number }> {
    return apiRequest('/bookings', { method: 'POST', body: input })
}

// Gets the bookings of the logged-in customer.
export function getMyBookings(query: BookingQuery = {}): Promise<Paginated<Booking>> {
  return apiRequest('/bookings/me', { query: { ...query } })
}

// Gets one booking.
export function getBooking(id: number): Promise<Booking> {
  return apiRequest(`/bookings/${id}`)
}

// Cancels a booking.
export function cancelBooking(id: number): Promise<Booking> {
  return apiRequest(`/bookings/${id}/cancel`, { method: 'PATCH' })
}

// Gets one page of all the bookings, for the admin.
export function listAllBookings(query: BookingQuery): Promise<Paginated<Booking>> {
  return apiRequest('/bookings', { query: { ...query } })
}

// The admin approves or rejects a booking.
export function reviewBooking(id: number, input: ReviewBookingInput): Promise<Booking> {
  return apiRequest(`/bookings/${id}/review`, { method: 'PATCH', body: input })
}

// The admin cancels an approved booking that is not paid.
export function cancelUnpaidBooking(id: number, reason: string): Promise<Booking> {
  return apiRequest(`/bookings/${id}/admin-cancel`, { method: 'PATCH', body: { reason } })
}

/** Admin moves a car through the rental: Approved → Active (handed over) → Completed (returned). */
export function updateItemStatus(itemId: number, itemStatus: ItemStatus): Promise<Booking> {
  return apiRequest(`/bookings/items/${itemId}/status`, { method: 'PATCH', body: { itemStatus } })
}

export interface DeliveryQuery {
  page?: number
  limit?: number
  status?: DeliveryStatus | ''
  pickupType?: 'Office' | 'Delivery' | ''
  date?: string
}

// Gets one page of pickups and deliveries, for the admin.
export function listDeliveries(query: DeliveryQuery): Promise<Paginated<DeliveryRow>> {
  return apiRequest('/bookings/locations', { query: { ...query } })
}

// Changes the status, the time and the fee of a delivery.
export function updateDelivery(
  locationId: number,
  input: { deliveryStatus: DeliveryStatus; scheduledTime: string | null; deliveryFee: number },
): Promise<DeliveryRow> {
  return apiRequest(`/bookings/locations/${locationId}`, { method: 'PATCH', body: input })
}
