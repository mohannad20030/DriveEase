import { z } from 'zod'

/** Body of POST /api/features and PUT /api/features/:id. */
export const featureInputSchema = z.object({
  name: z
    .string({ error: 'Name is required.' })
    .trim()
    .min(1, 'Name is required.')
    .max(100, 'Name can be at most 100 characters.'),
  description: z
    .string({ error: 'Description must be text.' })
    .trim()
    .max(1000, 'Description can be at most 1000 characters.')
    .nullish()
    .transform((text) => text || null),
})

export type FeatureInput = z.infer<typeof featureInputSchema>

const ID_MESSAGE = 'Feature id must be a whole number of 1 or more.'

export const featureIdParamsSchema = z.object({
  id: z.coerce.number({ error: ID_MESSAGE }).int(ID_MESSAGE).min(1, ID_MESSAGE).max(2_147_483_647, ID_MESSAGE),
})
