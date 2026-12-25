import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { getUnreadCount } from './notificationController.js'

export const notificationRoutes = Router()

notificationRoutes.get('/unread-count', authenticate, getUnreadCount)
