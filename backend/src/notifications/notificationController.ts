import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { getMyNotifications as listMyNotifications, getUnreadNotificationCount, markAllMyNotificationsAsRead, markMyNotificationAsRead, } from './notificationService.js'
import { notificationIdParamsSchema } from './notificationValidation.js'

// Returns the id of the logged-in user, or sends 401 if nobody is logged in.
function getUserId(req: Request): number {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user.id
}

// Sends the notifications of the logged-in user.
export async function getMyNotifications(req: Request, res: Response) {
  const notifications = await listMyNotifications(getUserId(req))
  return res.json(notifications)
}

// Marks one notification as read. Sends 204 (done, nothing to send back).
export async function markNotificationRead(req: Request, res: Response) {
  const { id } = validate(notificationIdParamsSchema, req.params)
  await markMyNotificationAsRead(getUserId(req), id)
  return res.status(204).end()
}

// Marks all the notifications as read. Sends 204 (done, nothing to send back).
export async function markAllNotificationsRead(req: Request, res: Response) {
  await markAllMyNotificationsAsRead(getUserId(req))
  return res.status(204).end()
}

// Sends how many notifications are not read yet.
export async function getUnreadCount(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const count = await getUnreadNotificationCount(req.user.id)
  return res.json({ count })
}
