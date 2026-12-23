import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { handleCreateCompany, handleUpdateCompany } from './companyController.js'

const companyRoutes = Router()

companyRoutes.use(authenticate)

companyRoutes.post('/', handleCreateCompany)
companyRoutes.put('/:id', handleUpdateCompany)

export default companyRoutes