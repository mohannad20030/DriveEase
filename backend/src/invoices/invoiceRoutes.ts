import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getInvoices, getInvoicesOfMe, patchInvoiceStatus, postInvoice } from './invoiceController.js'

export const invoiceRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

invoiceRoutes.get('/me', authenticate, getInvoicesOfMe)
invoiceRoutes.get('/', onlyAdmins, getInvoices)
invoiceRoutes.post('/', onlyAdmins, postInvoice)
invoiceRoutes.patch('/:id/status', onlyAdmins, patchInvoiceStatus)
