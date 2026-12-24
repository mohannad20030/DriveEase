import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import {
  handleCreateCompany,
  handleGetCompanyBookings,
  handleGetCompanyInvoices,
  handleGetCompanyPayments,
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
companyRoutes.get('/:id/bookings', handleGetCompanyBookings)
companyRoutes.get('/:id/payments', handleGetCompanyPayments)
companyRoutes.get('/:id/invoices', handleGetCompanyInvoices)
companyRoutes.put('/:id', handleUpdateCompany)

export default companyRoutes