import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { generateInvoice } from '../invoices/invoiceService.js'
import { bookingIsPaid } from '../deliveries/deliveryRepository.js'
import type { AuthUser } from '../types/auth.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import {
  completeBookingWhenAllCarsAreBack,
  findBookingById,
  findBookingIdOfItem,
  findBookings,
  findItemStatus,
  findUnavailableCars,
  isActiveMember,
  lockBooking,
  markCarAsHandedOver,
  markCarAsReturned,
  rememberWhoChangesTheStatus,
  saveReview,
  updateItemStatus,
  type BookingDetails,
} from './bookingReviewRepository.js'
import type { ListBookingsQuery, NewItemStatus, ReviewBookingInput } from './bookingReviewValidation.js'

const CAR_IS_TAKEN_ERROR = '23P01'

export async function listBookings(query: ListBookingsQuery): Promise<Paginated<BookingDetails>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findBookings(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

export async function getBookingForUser(bookingId: number, user: AuthUser): Promise<BookingDetails> {
  const booking = await getBooking(bookingId)
  if (!(await canSeeBooking(booking, user))) {
    throw new HttpError(404, 'Booking not found.')
  }
  return booking
}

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

async function getBooking(bookingId: number): Promise<BookingDetails> {
  const booking = await findBookingById(bookingId)
  if (!booking) {
    throw new HttpError(404, 'Booking not found.')
  }
  return booking
}

async function canSeeBooking(booking: BookingDetails, user: AuthUser): Promise<boolean> {
  if (user.role === 'Admin' || booking.userId === user.id) return true
  if (!booking.companyId) return false
  return isActiveMember(booking.companyId, user.id)
}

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

async function checkCarsAreAvailable(client: PoolClient, bookingId: number): Promise<void> {
  const unavailableCars = await findUnavailableCars(client, bookingId)
  if (unavailableCars.length > 0) {
    throw new HttpError(409, `Not available for these dates: ${unavailableCars.join(', ')}.`)
  }
}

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
