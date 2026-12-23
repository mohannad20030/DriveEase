import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import {
  handleJoinCompany,
  handleListCompanyMembers,
  handleUpdateMemberStatus,
} from './memberController.js'

const memberRoutes = Router()

memberRoutes.use(authenticate)

memberRoutes.post('/:id/join', handleJoinCompany)
memberRoutes.get('/:id/members', handleListCompanyMembers)
memberRoutes.patch('/:id/members/:userId', handleUpdateMemberStatus)

export default memberRoutes