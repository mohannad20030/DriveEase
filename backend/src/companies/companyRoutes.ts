import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import {
  handleCreateCompany,
  handleGetMyCompany,
  handleSearchCompanies,
  handleUpdateCompany,
  handleUpdateMyCompany,
} from './companyController.js'

const companyRoutes = Router()

companyRoutes.use(authenticate)

// Static / "me" routes must come BEFORE /:id
companyRoutes.get('/search', handleSearchCompanies)
companyRoutes.get('/me', handleGetMyCompany)
companyRoutes.put('/me', handleUpdateMyCompany)

companyRoutes.post('/', handleCreateCompany)
companyRoutes.put('/:id', handleUpdateCompany)

export default companyRoutes