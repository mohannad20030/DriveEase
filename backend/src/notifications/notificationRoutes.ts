import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { requireActiveCustomer } from '../middleware/authorize.js'
import {
  getMyNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationController.js'

export const notificationRoutes = Router()

notificationRoutes.get('/unread-count', authenticate, getUnreadCount)
notificationRoutes.get('/me', authenticate, requireActiveCustomer, getMyNotifications)
notificationRoutes.patch('/read-all', authenticate, requireActiveCustomer, markAllNotificationsRead)
notificationRoutes.patch('/:id/read', authenticate, requireActiveCustomer, markNotificationRead)
