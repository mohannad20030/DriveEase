import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import {
  getMyNotifications as listMyNotifications,
  getUnreadNotificationCount,
  markAllMyNotificationsAsRead,
  markMyNotificationAsRead,
} from './notificationService.js'
import { notificationIdParamsSchema } from './notificationValidation.js'

function getUserId(req: Request): number {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user.id
}

export async function getMyNotifications(req: Request, res: Response) {
  const notifications = await listMyNotifications(getUserId(req))
  return res.json(notifications)
}

export async function markNotificationRead(req: Request, res: Response) {
  const { id } = validate(notificationIdParamsSchema, req.params)
  await markMyNotificationAsRead(getUserId(req), id)
  return res.status(204).end()
}

export async function markAllNotificationsRead(req: Request, res: Response) {
  await markAllMyNotificationsAsRead(getUserId(req))
  return res.status(204).end()
}

export async function getUnreadCount(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const count = await getUnreadNotificationCount(req.user.id)
  return res.json({ count })
}
