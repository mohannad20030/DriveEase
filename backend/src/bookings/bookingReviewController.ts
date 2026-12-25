import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { changeItemStatus, getBookingForUser, listBookings, reviewBooking } from './bookingReviewService.js'
import {
  changeItemStatusSchema,
  itemIdParamsSchema,
  listBookingsQuerySchema,
  reviewBookingSchema,
} from './bookingReviewValidation.js'
import { bookingIdParamsSchema } from './bookingValidation.js'

function getLoggedInUser(req: Request) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user
}

export async function getBookings(req: Request, res: Response) {
  const query = validate(listBookingsQuerySchema, req.query)
  const bookings = await listBookings(query)
  return res.json(bookings)
}

export async function getBooking(req: Request, res: Response) {
  const { id } = validate(bookingIdParamsSchema, req.params)
  const booking = await getBookingForUser(id, getLoggedInUser(req))
  return res.json(booking)
}

export async function patchBookingReview(req: Request, res: Response) {
  const { id } = validate(bookingIdParamsSchema, req.params)
  const review = validate(reviewBookingSchema, req.body)
  const admin = getLoggedInUser(req)

  const booking = await reviewBooking(id, admin.id, review)
  await logActivity(admin.id, `BOOKING_${review.decision.toUpperCase()}`, 'bookings', id)
  return res.json(booking)
}

export async function patchItemStatus(req: Request, res: Response) {
  const { itemId } = validate(itemIdParamsSchema, req.params)
  const { itemStatus } = validate(changeItemStatusSchema, req.body)
  const admin = getLoggedInUser(req)

  const booking = await changeItemStatus(itemId, admin.id, itemStatus)
  const action = itemStatus === 'Active' ? 'CAR_HANDED_OVER' : 'CAR_RETURNED'
  await logActivity(admin.id, action, 'booking_items', itemId)
  return res.json(booking)
}
