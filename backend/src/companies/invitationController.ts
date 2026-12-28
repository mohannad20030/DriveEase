import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import { answerInvitation, inviteDriver } from './invitationService.js'
import { answerInvitationSchema, inviteDriverSchema } from './invitationValidation.js'

// Checks the email and sends the invitation. Sends 201 (created).
export async function postInvitation(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const { email } = validate(inviteDriverSchema, req.body)
  const invitation = await inviteDriver(user.id, email)
  return res.status(201).json({ invitation })
}

// Saves the answer of the invited person. Sends 204 (done, nothing to send back).
export async function patchInvitation(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'companyId')
  const { accept } = validate(answerInvitationSchema, req.body)
  await answerInvitation(user.id, companyId, accept)
  return res.status(204).end()
}
