import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { getUnreadNotificationCount } from './notificationService.js'

export async function getUnreadCount(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const count = await getUnreadNotificationCount(req.user.id)
  return res.json({ count })
}
