import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { requireActiveCustomer } from '../middleware/authorize.js'
import { postBooking } from './bookingController.js'

export const bookingRoutes = Router()

bookingRoutes.post(
  '/',
  authenticate,
  requireActiveCustomer,
  postBooking,
)