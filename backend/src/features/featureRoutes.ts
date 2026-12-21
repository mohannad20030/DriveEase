import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getFeatures, postFeature, putFeature, removeFeature } from './featureController.js'

export const featureRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

featureRoutes.get('/', getFeatures)
featureRoutes.post('/', onlyAdmins, postFeature)
featureRoutes.put('/:id', onlyAdmins, putFeature)
featureRoutes.delete('/:id', onlyAdmins, removeFeature)
