import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS']

// Refuses changes that come from another website. The browser sends the login cookie by itself, so without
// this check another website could send requests in the name of the user (CSRF).
export function checkOrigin(allowedOrigin: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const origin = req.headers.origin
    const isChange = !SAFE_METHODS.includes(req.method)

    if (isChange && origin && origin !== allowedOrigin) {
      throw new HttpError(403, 'This request comes from a website that is not allowed.')
    }
    next()
  }
}
