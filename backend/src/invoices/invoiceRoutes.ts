import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getInvoicesOfMe, postInvoice } from './invoiceController.js'

export const invoiceRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

invoiceRoutes.get('/me', authenticate, getInvoicesOfMe)
invoiceRoutes.post('/', onlyAdmins, postInvoice)
