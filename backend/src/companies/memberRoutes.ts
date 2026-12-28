import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { authenticate } from '../middleware/auth.js'
import { patchInvitation, postInvitation } from './invitationController.js'
import { handleGetEligibleDrivers, handleGetMyMemberships, handleListCompanyMembers, handleListMyCompanyMembers, handleUpdateMemberStatus, handleUpdateMyCompanyMemberStatus, } from './memberController.js'

const FIFTEEN_MINUTES = 15 * 60 * 1000

const limitInvitations = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many invitations. Please wait a few minutes and try again.' },
})

const memberRoutes = Router()

memberRoutes.use(authenticate)

// Static / "me" routes must come before /:id to avoid shadowing
memberRoutes.get('/memberships/me', handleGetMyMemberships)
memberRoutes.get('/me/members', handleListMyCompanyMembers)
memberRoutes.patch('/me/members/:userId', handleUpdateMyCompanyMemberStatus)
memberRoutes.get('/me/drivers', handleGetEligibleDrivers)
memberRoutes.post('/me/invitations', limitInvitations, postInvitation)
memberRoutes.patch('/invitations/:companyId', patchInvitation)

memberRoutes.get('/:id/members', handleListCompanyMembers)
memberRoutes.patch('/:id/members/:userId', handleUpdateMemberStatus)

export default memberRoutes