import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

const ACCOUNT_STATUSES = ['Pending', 'Active', 'Suspended', 'Deactivated'] as const
const CUSTOMER_TYPES = ['Individual', 'Company'] as const

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
const ID_MESSAGE = 'Customer id must be a whole number of 1 or more.'
const STATUS_MESSAGE = `Status must be one of: ${ACCOUNT_STATUSES.join(', ')}.`

export const customerIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(LARGEST_ID, ID_MESSAGE),
})

export const listCustomersQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
  status: z.enum(ACCOUNT_STATUSES, { error: STATUS_MESSAGE }).optional(),
  customerType: z.enum(CUSTOMER_TYPES, { error: 'Customer type must be Individual or Company.' }).optional(),
  verified: z.enum(['yes', 'no'], { error: 'Verified must be yes or no.' }).optional(),
})

export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>

export const changeStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUSES, { error: STATUS_MESSAGE }),
})
