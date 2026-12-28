import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { cancelUnpaidBooking, changeItemStatus, getBookingForUser, listBookings, reviewBooking } from './bookingReviewService.js'
import { cancelUnpaidBookingSchema, changeItemStatusSchema, itemIdParamsSchema, listBookingsQuerySchema, reviewBookingSchema, } from './bookingReviewValidation.js'
import { bookingIdParamsSchema } from './bookingValidation.js'

// Returns the logged-in user, or sends 401 if nobody is logged in.
function getLoggedInUser(req: Request) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user
}

// Sends the list of bookings to the admin, page by page.
export async function getBookings(req: Request, res: Response) {
  const query = validate(listBookingsQuerySchema, req.query)
  const bookings = await listBookings(query)
  return res.json(bookings)
}

// Sends the details of one booking, if this user is allowed to see it.
export async function getBooking(req: Request, res: Response) {
  const { id } = validate(bookingIdParamsSchema, req.params)
  const booking = await getBookingForUser(id, getLoggedInUser(req))
  return res.json(booking)
}

// The admin approves or rejects a booking. The decision is also saved in the activity logs.
export async function patchBookingReview(req: Request, res: Response) {
  const { id } = validate(bookingIdParamsSchema, req.params)
  const review = validate(reviewBookingSchema, req.body)
  const admin = getLoggedInUser(req)

  const booking = await reviewBooking(id, admin.id, review)
  await logActivity(admin.id, `BOOKING_${review.decision.toUpperCase()}`, 'bookings', id)
  return res.json(booking)
}

// The admin cancels a booking that was not paid. This is also saved in the activity logs.
export async function patchUnpaidBookingCancel(req: Request, res: Response) {
  const { id } = validate(bookingIdParamsSchema, req.params)
  const { reason } = validate(cancelUnpaidBookingSchema, req.body)
  const admin = getLoggedInUser(req)

  const booking = await cancelUnpaidBooking(id, admin.id, reason)
  await logActivity(admin.id, 'BOOKING_CANCELLED', 'bookings', id)
  return res.json(booking)
}

// The admin hands over a car or marks it as returned. This is also saved in the activity logs.
export async function patchItemStatus(req: Request, res: Response) {
  const { itemId } = validate(itemIdParamsSchema, req.params)
  const { itemStatus } = validate(changeItemStatusSchema, req.body)
  const admin = getLoggedInUser(req)

  const booking = await changeItemStatus(itemId, admin.id, itemStatus)
  const action = itemStatus === 'Active' ? 'CAR_HANDED_OVER' : 'CAR_RETURNED'
  await logActivity(admin.id, action, 'booking_items', itemId)
  return res.json(booking)
}
