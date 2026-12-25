import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import {
  handleGetEligibleDrivers,
  handleGetMyMemberships,
  handleJoinCompany,
  handleListCompanyMembers,
  handleListMyCompanyMembers,
  handleUpdateMemberStatus,
  handleUpdateMyCompanyMemberStatus,
} from './memberController.js'

const memberRoutes = Router()

memberRoutes.use(authenticate)

// Static / "me" routes must come before /:id to avoid shadowing
memberRoutes.get('/memberships/me', handleGetMyMemberships)
memberRoutes.get('/me/members', handleListMyCompanyMembers)
memberRoutes.patch('/me/members/:userId', handleUpdateMyCompanyMemberStatus)
memberRoutes.get('/me/drivers', handleGetEligibleDrivers)

memberRoutes.post('/:id/join', handleJoinCompany)
memberRoutes.get('/:id/members', handleListCompanyMembers)
memberRoutes.patch('/:id/members/:userId', handleUpdateMemberStatus)

export default memberRoutes