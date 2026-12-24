import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getDeliveries, patchDelivery } from './deliveryController.js'

export const deliveryRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

deliveryRoutes.get('/', onlyAdmins, getDeliveries)
deliveryRoutes.patch('/:id', onlyAdmins, patchDelivery)
