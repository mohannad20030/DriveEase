import { z } from 'zod'
import { email } from '../auth/authValidation.js'

export const inviteDriverSchema = z.object({ email })

export const answerInvitationSchema = z.object({
  accept: z.boolean({ error: 'Choose accept or decline.' }),
})
