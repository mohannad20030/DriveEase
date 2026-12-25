import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type {
  Booking,
  BookingStatus,
  BookingStep,
  CreateBookingInput,
  DeliveryRow,
  DeliveryStatus,
  ItemStatus,
  ReviewBookingInput,
} from '../types/booking'

export interface BookingQuery {
  page?: number
  limit?: number
  status?: BookingStatus | ''
  step?: BookingStep | ''
  search?: string
}

export function createBooking(input: CreateBookingInput): Promise<{ id: number }> {
    return apiRequest('/bookings', { method: 'POST', body: input })
}

export function getMyBookings(query: BookingQuery = {}): Promise<Paginated<Booking>> {
  return apiRequest('/bookings/me', { query: { ...query } })
}

export function getBooking(id: number): Promise<Booking> {
  return apiRequest(`/bookings/${id}`)
}

export function cancelBooking(id: number): Promise<Booking> {
  return apiRequest(`/bookings/${id}/cancel`, { method: 'PATCH' })
}

export function listAllBookings(query: BookingQuery): Promise<Paginated<Booking>> {
  return apiRequest('/bookings', { query: { ...query } })
}

export function reviewBooking(id: number, input: ReviewBookingInput): Promise<Booking> {
  return apiRequest(`/bookings/${id}/review`, { method: 'PATCH', body: input })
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

export function listDeliveries(query: DeliveryQuery): Promise<Paginated<DeliveryRow>> {
  return apiRequest('/bookings/locations', { query: { ...query } })
}

export function updateDelivery(
  locationId: number,
  input: { deliveryStatus: DeliveryStatus; scheduledTime: string | null; deliveryFee: number },
): Promise<DeliveryRow> {
  return apiRequest(`/bookings/locations/${locationId}`, { method: 'PATCH', body: input })
}
