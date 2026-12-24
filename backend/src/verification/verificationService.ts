import { pool } from '../db/database.js'
import type { PoolClient } from 'pg'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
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
  findCompanyDocumentFile,
  findCompanyDocumentsByCompanyId,
  findCompanyOwnerUserId,
  findUserDocumentFile,
  findUserDocumentsByUserId,
  insertVerificationReview,
  isCompanyManager,
  listPendingDocuments,
  lockAndUpdateCompanyDocumentStatus,
  lockAndUpdateUserDocumentStatus,
  type DocumentFile,
  type PendingDocumentQueueItem,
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

const FILE_NOT_FOUND_MESSAGE = 'Document file not found.'

async function assertCompanyManager(companyId: number, userId: number, role: string) {
  const allowed = await isCompanyManager(companyId, userId, role)
  if (!allowed) {
    throw new HttpError(403, 'Only a company manager can access company documents.')
  }
}

export async function uploadMyDocument(
  userId: number,
  input: UploadUserDocumentInput,
  file: DocumentFile,
) {
  return createUserDocument({
    userId,
    documentType: input.documentType,
    documentSide: input.documentSide,
    expiryDate: input.expiryDate,
    file,
  })
}

export async function getMyDocuments(userId: number) {
  return findUserDocumentsByUserId(userId)
}

export async function getUserDocumentFile(
  documentId: number,
  actor: { id: number; role: string },
): Promise<DocumentFile> {
  const file = await findUserDocumentFile(documentId)
  const canOpenFile = file && (actor.role === 'Admin' || file.userId === actor.id)

  if (!canOpenFile) {
    throw new HttpError(404, FILE_NOT_FOUND_MESSAGE)
  }
  return file
}

export async function uploadCompanyDocument(
  companyId: number,
  actor: { id: number; role: string },
  input: UploadCompanyDocumentInput,
  file: DocumentFile,
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  return createCompanyDocument({ companyId, documentType: input.documentType, file })
}

export async function getCompanyDocuments(
  companyId: number,
  actor: { id: number; role: string },
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  return findCompanyDocumentsByCompanyId(companyId)
}

export async function getCompanyDocumentFile(
  companyId: number,
  documentId: number,
  actor: { id: number; role: string },
): Promise<DocumentFile> {
  await assertCompanyManager(companyId, actor.id, actor.role)

  const file = await findCompanyDocumentFile(companyId, documentId)
  if (!file) {
    throw new HttpError(404, FILE_NOT_FOUND_MESSAGE)
  }
  return file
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

    if (
      updatedDoc.previousVerificationStatus !== decision &&
      (decision === 'Approved' || decision === 'Rejected')
    ) {
      let recipientUserId: number | null
      let subject = updatedDoc.documentType

      if ('userId' in updatedDoc) {
        recipientUserId = updatedDoc.userId
      } else {
        recipientUserId = await findCompanyOwnerUserId(client, updatedDoc.companyId)
        subject = 'company document'
      }

      if (recipientUserId !== null) {
        await notify(
          recipientUserId,
          `Verification ${decision.toLowerCase()}`,
          `Your ${subject} has been ${decision.toLowerCase()}.`,
          client,
        )
      }
    }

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

export async function isUserVerifiedForBooking(
  userId: number,
  client?: PoolClient,
): Promise<boolean> {
  const docs = await findUserDocumentsByUserId(userId, client)
  return docs.some((doc) => isVerified(doc))
}

export async function isDriverEligibleForBooking(
  userId: number,
  client?: PoolClient,
): Promise<boolean> {
  const docs = await findUserDocumentsByUserId(userId, client)

  const hasApprovedIdentity = docs.some(
    (doc) =>
      (doc.documentType === 'National ID' || doc.documentType === 'Passport') &&
      doc.verificationStatus === 'Approved',
  )
  const hasValidLicenseSide = (side: 'Front' | 'Back') =>
    docs.some(
      (doc) =>
        doc.documentType === 'Driving License' &&
        doc.documentSide === side &&
        doc.expiryDate !== null &&
        isVerified(doc),
    )

  return hasApprovedIdentity && hasValidLicenseSide('Front') && hasValidLicenseSide('Back')
}

export async function isCompanyVerifiedForBooking(
  companyId: number,
  client?: PoolClient,
): Promise<boolean> {
  const docs = await findCompanyDocumentsByCompanyId(companyId, client)
  return docs.some((doc) =>
    isVerified({ verificationStatus: doc.verificationStatus, expiryDate: null }),
  )
}
