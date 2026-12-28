import type { RequestHandler } from 'express'
import { validate } from '../middleware/validate.js'
import { bookingIdParamsSchema, createBookingSchema, listMyBookingsQuerySchema } from './bookingValidation.js'
import { cancelBooking, createBooking, listMyBookings } from './bookingService.js'
import { HttpError } from '../errors/httpError.js'

// Checks the input and creates a booking. Sends 201 (created).
export const postBooking: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const input = validate(createBookingSchema, req.body)
  const bookingId = await createBooking(req.user.id, input)

  return res.status(201).json({ id: bookingId })
}

// Sends the bookings of the logged-in customer, page by page.
export const getMyBookings: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const query = validate(listMyBookingsQuerySchema, req.query)
  const bookings = await listMyBookings(req.user.id, query)
  return res.json(bookings)
}

// Cancels a booking of the logged-in customer.
export const cancelMyBooking: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const { id } = validate(bookingIdParamsSchema, req.params)
  const booking = await cancelBooking(req.user.id, id)
  return res.json(booking)
}
