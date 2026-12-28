import { z } from 'zod'
import { paginationQuery } from '../utils/pagination.js'

export const MAINTENANCE_STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'] as const
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number]

const LARGEST_ID = 2_147_483_647
const DEFAULT_PAGE_SIZE = 10
const STATUS_MESSAGE = `Status must be one of: ${MAINTENANCE_STATUSES.join(', ')}.`

// Rule for an id in the address: a whole number of 1 or more.
function idFromUrl(message: string) {
  return z.coerce.number({ error: message }).int(message).min(1, message).max(LARGEST_ID, message)
}

export const maintenanceIdParamsSchema = z.object({
  id: idFromUrl('Maintenance id must be a whole number of 1 or more.'),
})

export const maintenanceCarParamsSchema = z.object({
  carId: idFromUrl('Car id must be a whole number of 1 or more.'),
})

export const listMaintenanceQuerySchema = paginationQuery(DEFAULT_PAGE_SIZE).extend({
  status: z.enum(MAINTENANCE_STATUSES, { error: STATUS_MESSAGE }).optional(),
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Search can be at most 100 characters.').optional(),
})

export type ListMaintenanceQuery = z.infer<typeof listMaintenanceQuerySchema>

export const maintenanceInputSchema = z
  .object({
    carId: z.number({ error: 'Choose a car.' }).int('Choose a car.').min(1, 'Choose a car.').max(LARGEST_ID, 'Choose a car.'),
    startDate: z.iso.datetime({ error: 'Choose a valid start date and time.' }),
    endDate: z.iso.datetime({ error: 'Choose a valid end date and time.' }),
    description: z
      .string({ error: 'Description must be text.' })
      .trim()
      .max(1000, 'Description can be at most 1000 characters.')
      .nullish()
      .transform((text) => text || null),
    maintenanceStatus: z.enum(MAINTENANCE_STATUSES, { error: STATUS_MESSAGE }).default('Scheduled'),
  })
  .refine(
    (input) => {
      const endsTooEarly = new Date(input.endDate) <= new Date(input.startDate)
      return !endsTooEarly
    },
    { message: 'The end must be after the start.', path: ['endDate'] }
  )

export type MaintenanceInput = z.infer<typeof maintenanceInputSchema>
