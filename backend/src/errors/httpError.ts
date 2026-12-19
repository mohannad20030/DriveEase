export class HttpError extends Error {
  readonly status: number
  /** Field-by-field messages, e.g. { page: 'Must be at least 1' }. */
  readonly details?: Record<string, string>

  constructor(status: number, message: string, details?: Record<string, string>) {
    super(message)
    this.status = status
    this.details = details
  }
}
