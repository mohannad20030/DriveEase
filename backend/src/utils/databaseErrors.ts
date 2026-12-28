/** PostgreSQL error codes we turn into friendly API errors. */
const UNIQUE_VIOLATION = '23505'
const FOREIGN_KEY_VIOLATION = '23503'

interface PostgresError {
  code?: string
  constraint?: string
}

// Reads the error as a PostgreSQL error, or returns an empty object if it is something else.
const asPostgresError = (error: unknown): PostgresError =>
  typeof error === 'object' && error !== null ? (error as PostgresError) : {}

/** True when a UNIQUE rule was broken, optionally only for the named constraint. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const { code, constraint: name } = asPostgresError(error)
  return code === UNIQUE_VIOLATION && (constraint === undefined || name === constraint)
}

/** True when a row points to another row that doesn't exist, or is still pointed to. */
export function isForeignKeyViolation(error: unknown, constraint?: string): boolean {
  const { code, constraint: name } = asPostgresError(error)
  return code === FOREIGN_KEY_VIOLATION && (constraint === undefined || name === constraint)
}
