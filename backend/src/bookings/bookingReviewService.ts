import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { generateInvoice } from '../invoices/invoiceService.js'
import { bookingIsPaid } from '../deliveries/deliveryRepository.js'
import type { AuthUser } from '../types/auth.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { bookingHasHandedOverCar, cancelApprovedBooking, completeBookingWhenAllCarsAreBack, findBookingById, findBookingIdOfItem, findBookings, findCustomerAndCar, findItemStatus, findUnavailableCars, isDriverOfBooking, lockBooking, markCarAsHandedOver, markCarAsReturned, rememberWhoChangesTheStatus, saveReview, updateItemStatus, } from './bookingReviewRepository.js'
import type { BookingDetails } from './bookingSql.js'
import type { ListBookingsQuery, NewItemStatus, ReviewBookingInput } from './bookingReviewValidation.js'

// The website looks for this title to show the celebration.
const HANDOVER_TITLE = 'Enjoy your car!'

const CAR_IS_TAKEN_ERROR = '23P01'

// Gets one page of bookings for the admin.
export async function listBookings(query: ListBookingsQuery): Promise<Paginated<BookingDetails>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findBookings(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Gets a booking, but sends 404 if this user is not allowed to see it.
export async function getBookingForUser(bookingId: number, user: AuthUser): Promise<BookingDetails> {
  const booking = await getBooking(bookingId)
  if (!(await canSeeBooking(booking, user))) {
    throw new HttpError(404, 'Booking not found.')
  }
  return booking
}

// Approves or rejects a booking and notifies the customer. An approval also creates the invoice. If one
// step fails, nothing is saved.
export async function reviewBooking(
  bookingId: number,
  adminId: number,
  { decision, notes }: ReviewBookingInput,
): Promise<BookingDetails> {
  await changeBooking(async (client) => {
    const booking = await checkBookingCanBeReviewed(client, bookingId)

    if (decision === 'Approved') {
      await checkCarsAreAvailable(client, bookingId)
    }

    await rememberWhoChangesTheStatus(client, adminId)
    await saveReview(client, bookingId, adminId, decision, notes)

    await notify(
      booking.userId,
      decision === 'Approved' ? 'Booking approved' : 'Booking rejected',
      `Your booking #${bookingId} has been ${decision.toLowerCase()}.`,
      client,
    )

    if (decision === 'Approved') {
      await generateInvoice(client, bookingId)
    }
  })

  return getBooking(bookingId)
}

// Cancels an approved booking that is not paid, and tells the customer why. The cars are free again.
export async function cancelUnpaidBooking(bookingId: number, adminId: number, reason: string): Promise<BookingDetails> {
  await changeBooking(async (client) => {
    const booking = await lockBooking(client, bookingId)

    if (!booking) {
      throw new HttpError(404, 'Booking not found.')
    }
    if (booking.bookingStatus !== 'Approved') {
      throw new HttpError(409, 'Only a booking that is waiting for payment can be cancelled.')
    }
    if (await bookingIsPaid(client, bookingId)) {
      throw new HttpError(409, 'This booking is already paid, so it cannot be cancelled here.')
    }
    if (await bookingHasHandedOverCar(client, bookingId)) {
      throw new HttpError(409, 'A car of this booking was already handed over, so it cannot be cancelled.')
    }

    await rememberWhoChangesTheStatus(client, adminId)
    await cancelApprovedBooking(client, bookingId, reason)
    await notify(booking.userId, 'Booking cancelled', `Your booking #${bookingId} has been cancelled. Reason: ${reason}`, client)
  })

  return getBooking(bookingId)
}

// Hands over a car (it must be approved and paid) or returns it (it must be handed over first).
export async function changeItemStatus(
  itemId: number,
  adminId: number,
  newStatus: NewItemStatus,
): Promise<BookingDetails> {
  const bookingId = await changeBooking(async (client) => {
    const idOfBooking = await findBookingIdOfItem(client, itemId)
    if (!idOfBooking) {
      throw new HttpError(404, 'Booked car not found.')
    }

    await lockBooking(client, idOfBooking)
    const currentStatus = await findItemStatus(client, itemId)

    if (newStatus === 'Active' && currentStatus !== 'Approved') {
      throw new HttpError(409, 'Only an approved car can be handed over.')
    }
    if (newStatus === 'Active' && !(await bookingIsPaid(client, idOfBooking))) {
      throw new HttpError(409, 'The customer has to pay before the car can be handed over.')
    }
    if (newStatus === 'Completed' && currentStatus !== 'Active') {
      throw new HttpError(409, 'Only a car that was handed over can be returned.')
    }

    await rememberWhoChangesTheStatus(client, adminId)
    await updateItemStatus(client, itemId, newStatus)
    if (newStatus === 'Active') {
      await markCarAsHandedOver(client, itemId)
      const { customerId, carName } = await findCustomerAndCar(client, itemId)
      await notify(customerId, HANDOVER_TITLE, `Congratulations! You received the ${carName}. Drive safely!`, client)
    } else {
      await markCarAsReturned(client, itemId)
    }

    const completedBookingUserId = await completeBookingWhenAllCarsAreBack(client, idOfBooking)
    if (completedBookingUserId !== null) {
      await notify(
        completedBookingUserId,
        'Booking completed',
        `Your booking #${idOfBooking} has been completed.`,
        client,
      )
    }
    return idOfBooking
  })

  return getBooking(bookingId)
}

// Gets a booking, or sends 404 if it does not exist.
async function getBooking(bookingId: number): Promise<BookingDetails> {
  const booking = await findBookingById(bookingId)
  if (!booking) {
    throw new HttpError(404, 'Booking not found.')
  }
  return booking
}

// Only the admin, the customer who booked and the drivers can see a booking.
async function canSeeBooking(booking: BookingDetails, user: AuthUser): Promise<boolean> {
  if (user.role === 'Admin' || booking.userId === user.id) return true
  return isDriverOfBooking(booking.id, user.id)
}

// Checks that the booking exists, is still pending and did not expire.
async function checkBookingCanBeReviewed(
  client: PoolClient,
  bookingId: number,
): Promise<{ userId: number }> {
  const booking = await lockBooking(client, bookingId)

  if (!booking) {
    throw new HttpError(404, 'Booking not found.')
  }
  if (booking.bookingStatus !== 'Pending') {
    throw new HttpError(409, `This booking is already ${booking.bookingStatus.toLowerCase()}.`)
  }
  if (booking.holdIsOver) {
    throw new HttpError(409, 'This request has expired, so it cannot be reviewed.')
  }
  return { userId: booking.userId }
}

// Stops the approval with 409 if a car is not free for these dates.
async function checkCarsAreAvailable(client: PoolClient, bookingId: number): Promise<void> {
  const unavailableCars = await findUnavailableCars(client, bookingId)
  if (unavailableCars.length > 0) {
    throw new HttpError(409, `Not available for these dates: ${unavailableCars.join(', ')}.`)
  }
}

// Runs the work in one transaction. If the database says that a car is already taken, sends a clear 409
// message.
async function changeBooking<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  try {
    return await withTransaction(work)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === CAR_IS_TAKEN_ERROR) {
      throw new HttpError(409, 'A car in this booking is not available for these dates.')
    }
    throw error
  }
}
