import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize, requireActiveCustomer } from '../middleware/authorize.js'
import {
  getBookingsToPayOfMe,
  getPayments,
  getPaymentsOfMe,
  patchPaymentStatus,
  postPayment,
} from './paymentController.js'

export const paymentRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

paymentRoutes.get('/me', authenticate, getPaymentsOfMe)
paymentRoutes.get('/me/to-pay', authenticate, getBookingsToPayOfMe)
paymentRoutes.post('/', authenticate, requireActiveCustomer, postPayment)

paymentRoutes.get('/', onlyAdmins, getPayments)
paymentRoutes.patch('/:id/status', onlyAdmins, patchPaymentStatus)
