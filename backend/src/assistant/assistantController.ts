import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { answerCustomer } from './assistantService.js'
import { askAssistantSchema } from './assistantValidation.js'
import { AssistantUnavailableError } from './openRouter.js'

// Checks the question, asks the assistant and sends the answer. Sends 503 if the AI is not available.
export async function postQuestion(req: Request, res: Response) {
  const { messages } = validate(askAssistantSchema, req.body)

  try {
    const answer = await answerCustomer(messages)
    return res.json({ answer })
  } catch (error) {
    if (error instanceof AssistantUnavailableError) {
      console.error('The assistant is not available.', error.message)
      return res.status(503).json({ error: 'The assistant is busy right now. Please try again later.' })
    }
    throw error
  }
}
