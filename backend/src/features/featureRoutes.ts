import { Router } from 'express'
import { requireAdmin } from '../middleware/temporaryAdminGuard.js'
import { getFeatures, postFeature, putFeature, removeFeature } from './featureController.js'

export const featureRoutes = Router()

featureRoutes.get('/', getFeatures)
featureRoutes.post('/', requireAdmin, postFeature)
featureRoutes.put('/:id', requireAdmin, putFeature)
featureRoutes.delete('/:id', requireAdmin, removeFeature)
