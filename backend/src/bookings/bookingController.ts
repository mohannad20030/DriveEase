import type { RequestHandler } from 'express'
import { validate } from '../middleware/validate.js'
import { createBookingSchema } from './bookingValidation.js'
import { createBooking } from './bookingService.js'
import { HttpError } from '../errors/httpError.js'

export const postBooking: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const input = validate(createBookingSchema, req.body)
  const bookingId = await createBooking(req.user.id, input)

  return res.status(201).json({ id: bookingId })
}