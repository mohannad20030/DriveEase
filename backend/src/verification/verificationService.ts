import { pool } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { removePrivateDocumentFile } from '../middleware/upload.js'
import {
  ACTION_TO_STATUS,
  isVerified,
  type ReviewAction,
  type ReviewDecision,
  type VerificationStatus,
} from './verificationPolicy.js'
import {
  createCompanyDocument,
  createUserDocument,
  findCompanyDocumentsByCompanyId,
  findUserDocumentsByUserId,
  insertVerificationReview,
  isCompanyManager,
  listPendingDocuments,
  lockAndUpdateCompanyDocumentStatus,
  lockAndUpdateUserDocumentStatus,
  type CompanyDocumentRow,
  type PendingDocumentQueueItem,
  type UserDocumentRow,
} from './verificationRepository.js'
import type {
  UploadCompanyDocumentInput,
  UploadUserDocumentInput,
} from './verificationValidation.js'

const ALLOWED_STATUSES: VerificationStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Resubmission Required',
]

function toPublicDocument(doc: UserDocumentRow) {
  const { fileUrl: _fileUrl, ...safeDoc } = doc
  return safeDoc
}

function toPublicCompanyDocument(doc: CompanyDocumentRow) {
  const { fileUrl: _fileUrl, ...safeDoc } = doc
  return safeDoc
}

async function assertCompanyManager(companyId: number, userId: number, role: string) {
  const allowed = await isCompanyManager(companyId, userId, role)
  if (!allowed) {
    throw new HttpError(403, 'Only a company manager can access company documents.')
  }
}

export async function uploadMyDocument(
  userId: number,
  input: UploadUserDocumentInput,
  storedFilename: string,
) {
  try {
    const doc = await createUserDocument({
      userId,
      documentType: input.documentType,
      documentSide: input.documentSide,
      fileUrl: storedFilename,
      expiryDate: input.expiryDate,
    })

    return toPublicDocument(doc)
  } catch (error) {
    await removePrivateDocumentFile(storedFilename)
    throw error
  }
}

export async function getMyDocuments(userId: number) {
  const docs = await findUserDocumentsByUserId(userId)
  return docs.map(toPublicDocument)
}

export async function uploadCompanyDocument(
  companyId: number,
  actor: { id: number; role: string },
  input: UploadCompanyDocumentInput,
  storedFilename: string,
) {
  try {
    await assertCompanyManager(companyId, actor.id, actor.role)

    const doc = await createCompanyDocument({
      companyId,
      documentType: input.documentType,
      fileUrl: storedFilename,
    })

    return toPublicCompanyDocument(doc)
  } catch (error) {
    await removePrivateDocumentFile(storedFilename)
    throw error
  }
}

export async function getCompanyDocuments(
  companyId: number,
  actor: { id: number; role: string },
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  const docs = await findCompanyDocumentsByCompanyId(companyId)
  return docs.map(toPublicCompanyDocument)
}

export async function getAdminDocumentQueue(
  status?: string,
): Promise<PendingDocumentQueueItem[]> {
  const resolvedStatus: VerificationStatus =
    status && ALLOWED_STATUSES.includes(status as VerificationStatus)
      ? (status as VerificationStatus)
      : 'Pending'

  return listPendingDocuments(resolvedStatus)
}

export async function reviewDocumentAsAdmin(input: {
  adminId: number
  kind: 'user' | 'company'
  documentId: number
  action: ReviewAction
  notes?: string | null
}) {
  if (input.kind !== 'user' && input.kind !== 'company') {
    throw new HttpError(400, 'Document kind must be "user" or "company".')
  }

  if (!Number.isInteger(input.documentId) || input.documentId <= 0) {
    throw new HttpError(400, 'Invalid document ID.')
  }

  const decision: ReviewDecision | undefined = ACTION_TO_STATUS[input.action]
  if (!decision) {
    throw new HttpError(400, 'Action must be one of: approve, reject, resubmit.')
  }

  const trimmedNotes = input.notes?.trim() ?? ''
  if ((input.action === 'reject' || input.action === 'resubmit') && !trimmedNotes) {
    throw new HttpError(
      400,
      'Review notes are required when rejecting or requesting resubmission.',
    )
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const updatedDoc =
      input.kind === 'user'
        ? await lockAndUpdateUserDocumentStatus(client, {
            documentId: input.documentId,
            status: decision,
          })
        : await lockAndUpdateCompanyDocumentStatus(client, {
            documentId: input.documentId,
            status: decision,
          })

    if (!updatedDoc) {
      throw new HttpError(404, 'Document not found.')
    }

    const review = await insertVerificationReview(client, {
      kind: input.kind,
      documentId: input.documentId,
      adminId: input.adminId,
      decision,
      notes: trimmedNotes || null,
    })

    await client.query('COMMIT')

    return {
      kind: input.kind,
      documentId: updatedDoc.id,
      decision,
      verificationStatus: updatedDoc.verificationStatus,
      reviewId: review.id,
      reviewedAt: review.reviewedAt,
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function isUserVerifiedForBooking(userId: number): Promise<boolean> {
  const docs = await findUserDocumentsByUserId(userId)
  return docs.some((doc) => isVerified(doc))
}

export async function isCompanyVerifiedForBooking(companyId: number): Promise<boolean> {
  const docs = await findCompanyDocumentsByCompanyId(companyId)
  return docs.some((doc) =>
    isVerified({ verificationStatus: doc.verificationStatus, expiryDate: null }),
  )
}