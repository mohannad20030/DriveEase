import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const DEFAULT_PAGE_SIZE = 15

export const listActivityLogsQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
  entity: z.string({ error: 'Area must be text.' }).max(50, 'Area can be at most 50 characters.').optional(),
  date: z.iso.date({ error: 'Choose a valid date.' }).optional(),
})

export type ListActivityLogsQuery = z.infer<typeof listActivityLogsQuerySchema>
