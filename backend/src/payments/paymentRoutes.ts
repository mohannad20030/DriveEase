import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getPayments, patchPaymentStatus } from './paymentController.js'

export const paymentRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

paymentRoutes.get('/', onlyAdmins, getPayments)
paymentRoutes.patch('/:id/status', onlyAdmins, patchPaymentStatus)
