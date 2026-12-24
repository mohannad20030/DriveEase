import type { NextFunction, Request, Response } from 'express'
import type { ZodError } from 'zod'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import type { ReviewAction } from './verificationPolicy.js'
import {
  getAdminDocumentQueue,
  getCompanyDocumentFile,
  getCompanyDocuments,
  getMyDocuments,
  getUserDocumentFile,
  reviewDocumentAsAdmin,
  uploadCompanyDocument,
  uploadMyDocument,
} from './verificationService.js'
import type { DocumentFile } from './verificationRepository.js'
import {
  uploadCompanyDocumentSchema,
  uploadUserDocumentSchema,
} from './verificationValidation.js'

function parsePositiveIntId(
  rawId: string | string[] | undefined,
  fieldName = 'id',
): number {
  const value = Array.isArray(rawId) ? rawId[0] : rawId
  const id = Number(value)
  if (!value || !Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, `Invalid ${fieldName}.`, {
      [fieldName]: `Invalid ${fieldName}.`,
    })
  }
  return id
}

function zodIssuesToFieldErrors(error: ZodError): Record<string, string> {
  const details: Record<string, string> = {}
  for (const issue of error.issues) {
    const firstSegment = issue.path[0]
    const key = typeof firstSegment === 'string' ? firstSegment : 'form'
    if (!Object.prototype.hasOwnProperty.call(details, key)) {
      details[key] = issue.message
    }
  }
  return details
}

function requireUser(req: Request) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }
  return req.user
}

function sendPrivateFile(res: Response, file: DocumentFile) {
  res.setHeader('Content-Type', file.mimeType)
  res.setHeader('Cache-Control', 'private, no-store')
  res.send(file.data)
}

export async function handleGetUserDocumentFile(req: Request, res: Response) {
  const user = requireUser(req)
  const documentId = parsePositiveIntId(req.params.id, 'documentId')

  const file = await getUserDocumentFile(documentId, user)
  sendPrivateFile(res, file)
}

export async function handleGetCompanyDocumentFile(req: Request, res: Response) {
  const user = requireUser(req)
  const companyId = parsePositiveIntId(req.params.id, 'companyId')
  const documentId = parsePositiveIntId(req.params.documentId, 'documentId')

  const file = await getCompanyDocumentFile(companyId, documentId, user)
  sendPrivateFile(res, file)
}

export async function handleUploadDocument(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req)

    if (!req.file) {
      throw new HttpError(400, 'Document file is required.', {
        file: 'Document file is required.',
      })
    }

    const parsed = uploadUserDocumentSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid document data.', zodIssuesToFieldErrors(parsed.error))
    }

    const document = await uploadMyDocument(user.id, parsed.data, {
      data: req.file.buffer,
      mimeType: req.file.mimetype,
    })
    res.status(201).json({ document })
  } catch (error) {
    next(error)
  }
}

export async function handleGetMyDocuments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req)
    const documents = await getMyDocuments(user.id)
    res.status(200).json({ documents })
  } catch (error) {
    next(error)
  }
}

export async function handleUploadCompanyDocument(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req)
    const companyId = parsePositiveIntId(req.params.id, 'companyId')

    if (!req.file) {
      throw new HttpError(400, 'Document file is required.', {
        file: 'Document file is required.',
      })
    }

    const parsed = uploadCompanyDocumentSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid document data.', zodIssuesToFieldErrors(parsed.error))
    }

    const document = await uploadCompanyDocument(
      companyId,
      user,
      parsed.data,
      { data: req.file.buffer, mimeType: req.file.mimetype },
    )
    res.status(201).json({ document })
  } catch (error) {
    next(error)
  }
}

export async function handleGetCompanyDocuments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req)
    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const documents = await getCompanyDocuments(companyId, user)
    res.status(200).json({ documents })
  } catch (error) {
    next(error)
  }
}

export async function handleGetAdminPendingDocuments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req)
    const status =
      typeof req.query.status === 'string' ? req.query.status : undefined
    const documents = await getAdminDocumentQueue(status)
    res.status(200).json({ documents })
  } catch (error) {
    next(error)
  }
}

export async function handleReviewDocument(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const admin = requireUser(req)
    const body = req.body as {
      kind?: 'user' | 'company'
      documentId?: unknown
      action?: ReviewAction
      notes?: string | null
    }

    const documentId = parsePositiveIntId(
      body.documentId === undefined || body.documentId === null
        ? undefined
        : String(body.documentId),
      'documentId',
    )

    if (body.kind !== 'user' && body.kind !== 'company') {
      throw new HttpError(400, 'Document kind must be "user" or "company".', {
        kind: 'Document kind must be "user" or "company".',
      })
    }

    if (
      body.action !== 'approve' &&
      body.action !== 'reject' &&
      body.action !== 'resubmit'
    ) {
      throw new HttpError(400, 'Action must be approve, reject, or resubmit.', {
        action: 'Action must be approve, reject, or resubmit.',
      })
    }

    const review = await reviewDocumentAsAdmin({
      adminId: admin.id,
      kind: body.kind,
      documentId,
      action: body.action,
      notes: body.notes ?? null,
    })

    const action = `DOCUMENT_${review.decision.toUpperCase().replaceAll(' ', '_')}`
    const entity = body.kind === 'user' ? 'user_documents' : 'company_documents'
    await logActivity(admin.id, action, entity, documentId)

    res.status(200).json({ review })
  } catch (error) {
    next(error)
  }
}