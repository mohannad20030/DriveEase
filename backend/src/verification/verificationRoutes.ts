import { Router, type NextFunction, type Request, type Response } from 'express'
import { authenticate } from '../middleware/auth.js'
import { documentUpload } from '../middleware/upload.js'
import {
  handleGetAdminPendingDocuments,
  handleGetCompanyDocuments,
  handleGetMyDocuments,
  handleReviewDocument,
  handleUploadCompanyDocument,
  handleUploadDocument,
} from './verificationController.js'

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please log in to continue.' })
    return
  }
  if (req.user.role !== 'Admin') {
    res.status(403).json({ error: 'Admin access required.' })
    return
  }
  next()
}

const router = Router()

router.use(authenticate)

// User documents
router.post('/', documentUpload('file'), handleUploadDocument)
router.get('/me', handleGetMyDocuments)

// Admin verification queue & review (mounted under /api/verification -> /api/verification/admin/...)
router.get('/admin/documents/pending', requireAdmin, handleGetAdminPendingDocuments)
router.post('/admin/documents/review', requireAdmin, handleReviewDocument)

// Company documents (manager only) — mounted at /api/companies
export const companyDocumentRoutes = Router()

companyDocumentRoutes.use(authenticate)
companyDocumentRoutes.post('/:id/documents', documentUpload('file'), handleUploadCompanyDocument)
companyDocumentRoutes.get('/:id/documents', handleGetCompanyDocuments)

export default router