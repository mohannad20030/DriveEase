import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { documentUpload } from '../middleware/upload.js'
import {
  handleGetCompanyDocuments,
  handleGetMyDocuments,
  handleUploadCompanyDocument,
  handleUploadDocument,
} from './verificationController.js'

const router = Router()

router.use(authenticate)

// User documents
router.post('/', documentUpload('file'), handleUploadDocument)
router.get('/me', handleGetMyDocuments)

// Company documents (manager only) — mounted at /api/companies
export const companyDocumentRoutes = Router()

companyDocumentRoutes.use(authenticate)
companyDocumentRoutes.post('/:id/documents', documentUpload('file'), handleUploadCompanyDocument)
companyDocumentRoutes.get('/:id/documents', handleGetCompanyDocuments)

export default router