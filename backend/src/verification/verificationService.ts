import { pool, withTransaction } from '../db/database.js'
import type { PoolClient } from 'pg'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { ACTION_TO_STATUS, isApproved, keepCurrentDocuments, type ReviewAction, type ReviewDecision, type VerificationStatus, } from './verificationPolicy.js'
import { createCompanyDocument, findCompanyDocumentFile, findCompanyDocumentsByCompanyId, findCompanyOwnerUserId, findOpenCompanyDocumentStatus, isCompanyManager, lockAndUpdateCompanyDocumentStatus, } from './companyDocumentRepository.js'
import { createUserDocument, findOpenUserDocumentStatus, findUserDocumentFile, findUserDocumentsByUserId, lockAndUpdateUserDocumentStatus, type DocumentFile, } from './userDocumentRepository.js'
import { insertVerificationReview, listPendingDocuments, type PendingDocumentQueueItem, } from './verificationRepository.js'
import type { UploadCompanyDocumentInput, UploadUserDocumentInput, } from './verificationValidation.js'

const ALLOWED_STATUSES: VerificationStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Resubmission Required',
]

const FILE_NOT_FOUND_MESSAGE = 'Document file not found.'

// Sends 403 if this user is not the owner of the company or an admin.
async function assertCompanyManager(companyId: number, userId: number, role: string) {
  const allowed = await isCompanyManager(companyId, userId, role)
  if (!allowed) {
    throw new HttpError(403, 'Only a company manager can access company documents.')
  }
}

// Stops the same document from being sent again and again. It can be sent again only after the admin refuses it.
function checkCanUpload(openStatus: VerificationStatus | null): void {
  if (openStatus === 'Approved') throw new HttpError(409, 'This document is already approved.')
  if (openStatus === 'Pending') throw new HttpError(409, 'You already sent this document. Please wait for our review.')
}

// Saves a document of the user.
export async function uploadMyDocument(
  userId: number,
  input: UploadUserDocumentInput,
  file: DocumentFile,
) {
  const newDocument = { userId, documentType: input.documentType, documentSide: input.documentSide, file }

  return withTransaction(async (client) => {
    checkCanUpload(await findOpenUserDocumentStatus(client, newDocument))
    return createUserDocument(newDocument, client)
  })
}

// Gets the documents of the user.
export async function getMyDocuments(userId: number) {
  return keepCurrentDocuments(await findUserDocumentsByUserId(userId))
}

// Gets the file for its owner or an admin. Everyone else gets 404.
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

// Checks the access, then saves a document of the company.
export async function uploadCompanyDocument(
  companyId: number,
  actor: { id: number; role: string },
  input: UploadCompanyDocumentInput,
  file: DocumentFile,
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  const newDocument = { companyId, documentType: input.documentType, file }

  return withTransaction(async (client) => {
    checkCanUpload(await findOpenCompanyDocumentStatus(client, newDocument))
    return createCompanyDocument(newDocument, client)
  })
}

// Checks the access, then gets the documents of the company.
export async function getCompanyDocuments(
  companyId: number,
  actor: { id: number; role: string },
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  return keepCurrentDocuments(await findCompanyDocumentsByCompanyId(companyId))
}

// Checks the access, then gets the file of a company document.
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

// Gets the documents with the chosen status, or the current version of every document with "All". The default is Pending.
export async function getAdminDocumentQueue(
  status?: string,
): Promise<PendingDocumentQueueItem[]> {
  if (status === 'All') {
    const documents = await listPendingDocuments(null)
    return keepCurrentDocuments(documents, (document) => `${document.kind}-${document.companyId ?? document.ownerId}`)
  }

  const resolvedStatus: VerificationStatus =
    status && ALLOWED_STATUSES.includes(status as VerificationStatus)
      ? (status as VerificationStatus)
      : 'Pending'

  return listPendingDocuments(resolvedStatus)
}

// Saves the decision and notifies the customer when it is approved or rejected. A note is required unless
// it is approved.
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

// A user is verified with an approved ID or passport and both sides of the driving license.
export async function isUserVerified(userId: number, client?: PoolClient): Promise<boolean> {
  const documents = await findUserDocumentsByUserId(userId, client)
  const approved = documents.filter(isApproved)

  const hasId = approved.some(
    (document) => document.documentType === 'National ID' || document.documentType === 'Passport',
  )
  // Checks if this side of the driving license is approved.
  const hasLicense = (side: 'Front' | 'Back') =>
    approved.some((document) => document.documentType === 'Driving License' && document.documentSide === side)

  return hasId && hasLicense('Front') && hasLicense('Back')
}

// A company is verified with at least one approved document.
export async function isCompanyVerifiedForBooking(companyId: number, client?: PoolClient): Promise<boolean> {
  const documents = await findCompanyDocumentsByCompanyId(companyId, client)
  return documents.some(isApproved)
}
