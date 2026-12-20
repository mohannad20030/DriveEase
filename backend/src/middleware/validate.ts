import type { z } from 'zod'
import { HttpError } from '../errors/httpError.js'

/**
 * Checks request input (query, params or body) against a zod schema.
 * Returns the cleaned, typed value, or throws a 400 with a message per field.
 */
export function validate<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input)
  if (result.success) return result.data

  const details: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'input'
    details[field] ??= issue.message
  }
  throw new HttpError(400, 'Some of the values sent are not valid.', details)
}
