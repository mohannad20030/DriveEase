import { z } from 'zod'

export const MAX_PAGE_SIZE = 50

/** The shape every paginated list endpoint returns. Matches Paginated<T> in the frontend. */
export interface Paginated<T> {
  data: T[]
  page: number
  limit: number
  total: number
  totalPages: number
}

/** ?page=&limit= query parameters, with a default page size per endpoint. */
export function paginationQuery(defaultLimit: number) {
  return z.object({
    page: z.coerce.number().int().min(1, 'Page must be 1 or more.').default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be 1 or more.')
      .max(MAX_PAGE_SIZE, `Limit can be at most ${MAX_PAGE_SIZE}.`)
      .default(defaultLimit),
  })
}

// Returns how many rows to skip. For example, page 3 with 10 rows skips the first 20.
export function toOffset(page: number, limit: number): number {
  return (page - 1) * limit
}

// Puts one page of rows together with the page number, the total and the number of pages.
export function toPaginated<T>(data: T[], total: number, page: number, limit: number): Paginated<T> {
  return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
}
