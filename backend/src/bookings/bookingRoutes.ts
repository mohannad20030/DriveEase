import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize, requireActiveCustomer } from '../middleware/authorize.js'
import { cancelMyBooking, getMyBookings, postBooking } from './bookingController.js'
import { getBooking, getBookings, patchBookingReview, patchItemStatus } from './bookingReviewController.js'

export const bookingRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

bookingRoutes.post(
  '/',
  authenticate,
  requireActiveCustomer,
  postBooking,
)

bookingRoutes.get('/me', authenticate, requireActiveCustomer, getMyBookings)
bookingRoutes.patch('/:id/cancel', authenticate, requireActiveCustomer, cancelMyBooking)

bookingRoutes.get('/', onlyAdmins, getBookings)
bookingRoutes.get('/:id', authenticate, getBooking)
bookingRoutes.patch('/:id/review', onlyAdmins, patchBookingReview)
bookingRoutes.patch('/items/:itemId/status', onlyAdmins, patchItemStatus)
