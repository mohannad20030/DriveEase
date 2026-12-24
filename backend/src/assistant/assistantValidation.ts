import { z } from 'zod'

const LONGEST_MESSAGE = 1000
const LONGEST_CHAT = 11

const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant'], { error: 'Role must be user or assistant.' }),
  content: z
    .string({ error: 'Write a message.' })
    .trim()
    .min(1, 'Write a message.')
    .max(LONGEST_MESSAGE, `A message can be at most ${LONGEST_MESSAGE} characters.`),
})

export const askAssistantSchema = z.object({
  messages: z
    .array(chatMessageSchema, { error: 'Write a message.' })
    .min(1, 'Write a message.')
    .max(LONGEST_CHAT, 'This chat is too long. Start a new one.')
    .refine((messages) => messages.at(-1)?.role === 'user', 'The last message must be a question.'),
})

export type ChatMessage = z.infer<typeof chatMessageSchema>
