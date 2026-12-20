import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'

/**
 * TEMPORARY stand-in for the real admin check, until login (SCRUM-13) is merged.
 *
 * Locked by default: every admin request gets 401. For local development only,
 * set ALLOW_ADMIN_WITHOUT_LOGIN=true in backend/.env to let admin requests through.
 *
 * When SCRUM-13 is done, replace requireAdmin with the real middleware
 * (token check + role check) and isAdminRequest with `req.user?.role === 'Admin'`.
 */
const adminWithoutLogin = () => process.env.ALLOW_ADMIN_WITHOUT_LOGIN === 'true'

if (adminWithoutLogin()) {
  console.warn('WARNING: ALLOW_ADMIN_WITHOUT_LOGIN=true, so admin routes need no login. Never use this outside development.')
}

/** Whether this request comes from an admin. */
export function isAdminRequest(_req: Request): boolean {
  return adminWithoutLogin()
}

/** Route guard: only admins may continue. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!isAdminRequest(req)) {
    throw new HttpError(401, 'You must be logged in as an admin to do this.')
  }
  next()
}
