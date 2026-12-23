import { HttpError } from '../errors/httpError.js'
import { insertBooking } from './bookingRepository.js'
import type { CreateBookingInput } from './bookingValidation.js'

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