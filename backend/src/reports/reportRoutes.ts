import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getSummary } from './reportController.js'

export const reportRoutes = Router()

reportRoutes.get('/summary', authenticate, authorize('Admin'), getSummary)
