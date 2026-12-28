import { HttpError } from '../errors/httpError.js'
import { cancelBookingByCreator, expireDueBookings, findMyBookings, } from './bookingRepository.js'
import { findBookingById } from './bookingReviewRepository.js'
import type { BookingDetails } from './bookingSql.js'
import { insertBooking } from './createBookingRepository.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import type { CreateBookingInput, ListMyBookingsQuery } from './bookingValidation.js'

// Checks that the same car is not chosen twice for the same dates, then saves the booking.
export async function createBooking(
  userId: number,
  input: CreateBookingInput,
): Promise<number> {
  // Prevent overlapping date ranges for the same car in one request.
  for (let i = 0; i < input.items.length; i++) {
    for (let j = i + 1; j < input.items.length; j++) {
      const first = input.items[i]
      const second = input.items[j]

      if (
        first.carId === second.carId &&
        new Date(first.startDate) < new Date(second.endDate) &&
        new Date(first.endDate) > new Date(second.startDate)
      ) {
        throw new HttpError(
          409,
          `Car ${first.carId} has overlapping dates in this booking.`,
        )
      }
    }
  }

  return insertBooking(userId, input)
}

// Gets one page of bookings of this user.
export async function listMyBookings(
  userId: number,
  query: ListMyBookingsQuery,
): Promise<Paginated<BookingDetails>> {
  const { page, limit, status } = query
  const { rows, total } = await findMyBookings(userId, status ?? null, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Cancels a pending booking, or sends a clear error if it is not possible.
export async function cancelBooking(userId: number, bookingId: number): Promise<BookingDetails> {
  const result = await cancelBookingByCreator(userId, bookingId)
  if (result === 'not-found') {
    throw new HttpError(404, 'Booking not found.')
  }
  if (result === 'not-pending') {
    throw new HttpError(409, 'Only Pending bookings can be cancelled.')
  }

  const booking = await findBookingById(bookingId)
  if (!booking) {
    throw new HttpError(404, 'Booking not found.')
  }
  return booking
}

// Expires the bookings that nobody reviewed in time.
export async function expireOverdueBookings(): Promise<{ bookingsExpired: number; itemsExpired: number }> {
  return expireDueBookings()
}
