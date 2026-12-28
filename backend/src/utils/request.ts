import type { Request } from 'express'
import { HttpError } from '../errors/httpError.js'
import type { AuthUser } from '../types/auth.js'

// Returns the logged-in user, or sends 401 if nobody is logged in.
export function getLoggedInUser(req: Request): AuthUser {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user
}

// Reads an id from the address, or sends 400 if it is not a whole number of 1 or more.
export function getIdFromUrl(req: Request, name: string): number {
  const id = Number(req.params[name])
  if (!Number.isInteger(id) || id <= 0) {
    const message = 'The id in the link must be a whole number of 1 or more.'
    throw new HttpError(400, message, { [name]: message })
  }
  return id
}
