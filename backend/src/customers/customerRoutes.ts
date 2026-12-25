import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getCustomer, getCustomers, patchCustomerStatus } from './customerController.js'

export const customerRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

customerRoutes.get('/', onlyAdmins, getCustomers)
customerRoutes.get('/:id', onlyAdmins, getCustomer)
customerRoutes.patch('/:id/status', onlyAdmins, patchCustomerStatus)
