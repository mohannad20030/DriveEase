import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { postQuestion } from './assistantController.js'

const TEN_MINUTES = 10 * 60 * 1000

const limitQuestions = rateLimit({
  windowMs: TEN_MINUTES,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'You asked many questions. Please wait a few minutes and try again.' },
})

export const assistantRoutes = Router()

assistantRoutes.post('/', limitQuestions, postQuestion)
