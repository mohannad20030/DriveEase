import { Router, type NextFunction, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { authenticate } from '../middleware/auth.js'
import { documentUpload } from '../middleware/upload.js'
import { handleGetAdminPendingDocuments, handleGetCompanyDocumentFile, handleGetCompanyDocuments, handleGetMyDocuments, handleGetUserDocumentFile, handleReviewDocument, handleUploadCompanyDocument, handleUploadDocument, } from './verificationController.js'

// Allows only admins. Sends 401 if nobody is logged in, and 403 for other users.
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

const FIFTEEN_MINUTES = 15 * 60 * 1000

const limitUploads = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'You uploaded many documents. Please wait a few minutes and try again.' },
})

const router = Router()

router.use(authenticate)

// User documents
router.post('/', limitUploads, documentUpload('file'), handleUploadDocument)
router.get('/me', handleGetMyDocuments)
router.get('/:id/file', handleGetUserDocumentFile)

// Admin verification queue & review (mounted under /api/verification -> /api/verification/admin/...)
router.get('/admin/documents/pending', requireAdmin, handleGetAdminPendingDocuments)
router.post('/admin/documents/review', requireAdmin, handleReviewDocument)

// Company documents (manager only) — mounted at /api/companies
export const companyDocumentRoutes = Router()

companyDocumentRoutes.use(authenticate)
companyDocumentRoutes.post('/:id/documents', limitUploads, documentUpload('file'), handleUploadCompanyDocument)
companyDocumentRoutes.get('/:id/documents', handleGetCompanyDocuments)
companyDocumentRoutes.get('/:id/documents/:documentId/file', handleGetCompanyDocumentFile)

export default router