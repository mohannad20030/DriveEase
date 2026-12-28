import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import type { DocumentFile } from './userDocumentRepository.js'
import { getAdminDocumentQueue, getCompanyDocumentFile, getCompanyDocuments, getMyDocuments, getUserDocumentFile, reviewDocumentAsAdmin, uploadCompanyDocument, uploadMyDocument, } from './verificationService.js'
import { reviewDocumentSchema, uploadCompanyDocumentSchema, uploadUserDocumentSchema } from './verificationValidation.js'

// Gets the uploaded file, or sends 400 if there is none.
function getUploadedFile(req: Request): DocumentFile {
  if (!req.file) {
    throw new HttpError(400, 'Document file is required.', { file: 'Document file is required.' })
  }
  return { data: req.file.buffer, mimeType: req.file.mimetype }
}

// Sends a private file. The browser is not allowed to keep a copy of it.
function sendPrivateFile(res: Response, file: DocumentFile) {
  res.setHeader('Content-Type', file.mimeType)
  res.setHeader('Cache-Control', 'private, no-store')
  return res.send(file.data)
}

// Uploads a document of the logged-in user. Sends 201 (created).
export async function handleUploadDocument(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const file = getUploadedFile(req)
  const input = validate(uploadUserDocumentSchema, req.body)
  const document = await uploadMyDocument(user.id, input, file)
  return res.status(201).json({ document })
}

// Sends the documents of the logged-in user.
export async function handleGetMyDocuments(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const documents = await getMyDocuments(user.id)
  return res.json({ documents })
}

// Sends the file of a user document, only to its owner or an admin.
export async function handleGetUserDocumentFile(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const file = await getUserDocumentFile(getIdFromUrl(req, 'id'), user)
  return sendPrivateFile(res, file)
}

// Uploads a document of a company. Sends 201 (created).
export async function handleUploadCompanyDocument(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const file = getUploadedFile(req)
  const input = validate(uploadCompanyDocumentSchema, req.body)
  const document = await uploadCompanyDocument(companyId, user, input, file)
  return res.status(201).json({ document })
}

// Sends the documents of a company.
export async function handleGetCompanyDocuments(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const documents = await getCompanyDocuments(getIdFromUrl(req, 'id'), user)
  return res.json({ documents })
}

// Sends the file of a company document, only to its owner or an admin.
export async function handleGetCompanyDocumentFile(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const documentId = getIdFromUrl(req, 'documentId')
  const file = await getCompanyDocumentFile(companyId, documentId, user)
  return sendPrivateFile(res, file)
}

// Sends the documents that the admin has to review.
export async function handleGetAdminPendingDocuments(req: Request, res: Response) {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined
  const documents = await getAdminDocumentQueue(status)
  return res.json({ documents })
}

// The admin reviews a document. The decision is also saved in the activity logs.
export async function handleReviewDocument(req: Request, res: Response) {
  const admin = getLoggedInUser(req)
  const input = validate(reviewDocumentSchema, req.body)
  const review = await reviewDocumentAsAdmin({ adminId: admin.id, ...input })

  const action = `DOCUMENT_${review.decision.toUpperCase().replaceAll(' ', '_')}`
  const entity = input.kind === 'user' ? 'user_documents' : 'company_documents'
  await logActivity(admin.id, action, entity, input.documentId)

  return res.json({ review })
}
