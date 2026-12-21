import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'

function adminIsAllowedWithoutLogin(): boolean {
  return process.env.ALLOW_ADMIN_WITHOUT_LOGIN === 'true'
}

if (adminIsAllowedWithoutLogin()) {
  console.warn('WARNING: ALLOW_ADMIN_WITHOUT_LOGIN=true, so admin routes need no login. Never use this outside development.')
}

export function isAdminRequest(_req: Request): boolean {
  return adminIsAllowedWithoutLogin()
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!isAdminRequest(req)) {
    throw new HttpError(401, 'You must be logged in as an admin to do this.')
  }
  next()
}
