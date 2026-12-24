import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getActivityLogs } from './activityLogController.js'

export const activityLogRoutes = Router()

activityLogRoutes.get('/', authenticate, authorize('Admin'), getActivityLogs)
