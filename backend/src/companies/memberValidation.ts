import { z } from 'zod'

export const updateMemberStatusSchema = z.object({
  status: z.enum(['Active', 'Rejected', 'Removed']),
})

export type UpdateMemberStatusInput = z.infer<typeof updateMemberStatusSchema>