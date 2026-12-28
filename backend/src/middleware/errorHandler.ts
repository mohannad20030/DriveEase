import type { ErrorRequestHandler } from 'express'
import { HttpError } from '../errors/httpError.js'

// Catches every error and sends the answer. An unexpected error becomes 500, without showing its details to
// the user.
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) return next(error)

  const candidateStatus =
    typeof error === 'object' && error !== null && 'status' in error
      ? error.status
      : undefined
  const status =
    typeof candidateStatus === 'number' &&
    Number.isInteger(candidateStatus) &&
    candidateStatus >= 400 &&
    candidateStatus < 500
      ? candidateStatus
      : 500

  if (status === 500) {
    console.error(error)
  }

  const message =
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
      ? error.message
      : 'Internal server error.'

  return res.status(status).json({
    error: status === 500 ? 'Internal server error.' : message,
    ...(error instanceof HttpError && error.details ? { details: error.details } : {}),
  })
}
