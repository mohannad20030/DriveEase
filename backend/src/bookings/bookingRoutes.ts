import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { requireActiveCustomer } from '../middleware/authorize.js'
import { cancelMyBooking, getMyBookings, postBooking } from './bookingController.js'

export const bookingRoutes = Router()

bookingRoutes.post(
  '/',
  authenticate,
  requireActiveCustomer,
  postBooking,
)

bookingRoutes.get('/me', authenticate, requireActiveCustomer, getMyBookings)
bookingRoutes.patch('/:id/cancel', authenticate, requireActiveCustomer, cancelMyBooking)
