import { z } from 'zod'

const POSTGRES_MAX_INT = 2_147_483_647
const ID_MESSAGE = 'Notification id must be a whole number of 1 or more.'

export const notificationIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE })
    .int(ID_MESSAGE)
    .min(1, ID_MESSAGE)
    .max(POSTGRES_MAX_INT, 'Notification id is too large.'),
})
