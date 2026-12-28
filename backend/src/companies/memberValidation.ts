import { z } from 'zod'

export const updateMemberStatusSchema = z.object({
  status: z.enum(['Removed'], { error: 'You can only remove a member. To add someone, send an invitation.' }),
})

export type UpdateMemberStatusInput = z.infer<typeof updateMemberStatusSchema>