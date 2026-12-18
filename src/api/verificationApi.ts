import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, includesText, isUserVerified, log, nextId, notify, now, paginate, requireAdmin, save } from './mockDb'
import type { Paginated } from '../types/api'
import type {
  CompanyDocument,
  PendingDocument,
  ReviewInput,
  UploadDocumentInput,
  UserDocument,
  VerificationStatus,
} from '../types/document'

const MAX_UPLOAD_MB = 5
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

export function validateUpload(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return 'Upload a JPG, PNG, WEBP or PDF file.'
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `The file must be smaller than ${MAX_UPLOAD_MB} MB.`
  return null
}

/** Mock only: keeps small images as data URLs so they survive a refresh. */
function fileToUrl(file: File): Promise<string> {
  if (file.size > 1_500_000) return Promise.resolve(URL.createObjectURL(file))
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => resolve(URL.createObjectURL(file))
    reader.readAsDataURL(file)
  })
}

function toFormData(input: UploadDocumentInput): FormData {
  const form = new FormData()
  form.append('file', input.file)
  form.append('documentType', input.documentType)
  if (input.documentSide) form.append('documentSide', input.documentSide)
  if (input.expiryDate) form.append('expiryDate', input.expiryDate)
  return form
}

export function getMyDocuments(): Promise<UserDocument[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      return db()
        .userDocuments.filter((d) => d.userId === user.id)
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    })
  return apiRequest('/documents/me')
}

export async function uploadMyDocument(input: UploadDocumentInput): Promise<UserDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  if (!USE_MOCKS) return apiRequest('/documents/me', { method: 'POST', body: toFormData(input) })
  const fileUrl = await fileToUrl(input.file)
  return mock(() => {
    const user = currentUser()!
    const d = db()
    const document: UserDocument = {
      id: nextId(),
      userId: user.id,
      documentType: input.documentType as UserDocument['documentType'],
      documentSide: input.documentSide ?? null,
      fileUrl,
      verificationStatus: 'Pending',
      expiryDate: input.expiryDate ?? null,
      uploadedAt: now(),
      reviewNotes: null,
    }
    // A new upload of the same document replaces the old one.
    d.userDocuments = d.userDocuments.filter(
      (x) => !(x.userId === user.id && x.documentType === document.documentType && x.documentSide === document.documentSide),
    )
    d.userDocuments.push(document)
    log(user.id, 'Uploaded document', 'user_documents', document.id)
    save()
    return document
  }, 600)
}

export function getCompanyDocuments(): Promise<CompanyDocument[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const company = db().companies.find((c) => c.managerUserId === user.id)
      if (!company) throw new ApiError(403, 'Only company managers can view company documents.')
      return db().companyDocuments.filter((d) => d.companyId === company.id)
    })
  return apiRequest('/companies/me/documents')
}

export async function uploadCompanyDocument(input: UploadDocumentInput): Promise<CompanyDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  if (!USE_MOCKS) return apiRequest('/companies/me/documents', { method: 'POST', body: toFormData(input) })
  const fileUrl = await fileToUrl(input.file)
  return mock(() => {
    const user = currentUser()!
    const d = db()
    const company = d.companies.find((c) => c.managerUserId === user.id)
    if (!company) throw new ApiError(403, 'Only company managers can upload company documents.')
    const document: CompanyDocument = {
      id: nextId(),
      companyId: company.id,
      documentType: input.documentType,
      fileUrl,
      verificationStatus: 'Pending',
      uploadedAt: now(),
      reviewNotes: null,
    }
    d.companyDocuments = d.companyDocuments.filter((x) => !(x.companyId === company.id && x.documentType === input.documentType))
    d.companyDocuments.push(document)
    log(user.id, 'Uploaded company document', 'company_documents', document.id)
    save()
    return document
  }, 600)
}

export interface DocumentQuery {
  page?: number
  limit?: number
  search?: string
  status?: VerificationStatus | ''
  kind?: 'user' | 'company' | ''
}

export function listDocumentsForReview(query: DocumentQuery): Promise<Paginated<PendingDocument>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const d = db()
      const rows: PendingDocument[] = [
        ...d.userDocuments.map((x) => {
          const u = d.users.find((y) => y.id === x.userId)!
          return {
            kind: 'user' as const,
            id: x.id,
            ownerName: u.fullName,
            ownerEmail: u.email,
            documentType: x.documentType,
            documentSide: x.documentSide,
            fileUrl: x.fileUrl,
            expiryDate: x.expiryDate,
            verificationStatus: x.verificationStatus,
            uploadedAt: x.uploadedAt,
          }
        }),
        ...d.companyDocuments.map((x) => {
          const c = d.companies.find((y) => y.id === x.companyId)!
          return {
            kind: 'company' as const,
            id: x.id,
            ownerName: c.companyName,
            ownerEmail: c.contactEmail ?? '',
            documentType: x.documentType,
            documentSide: null,
            fileUrl: x.fileUrl,
            expiryDate: null,
            verificationStatus: x.verificationStatus,
            uploadedAt: x.uploadedAt,
          }
        }),
      ]
        .filter((x) => !query.status || x.verificationStatus === query.status)
        .filter((x) => !query.kind || x.kind === query.kind)
        .filter((x) => includesText([x.ownerName, x.ownerEmail, x.documentType], query.search))
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      return paginate(rows, query.page, query.limit)
    })
  return apiRequest('/verification/documents', { query: { ...query } })
}

export function reviewDocument(input: ReviewInput): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      if (input.decision !== 'Approved' && !input.notes?.trim()) {
        throw new ApiError(400, 'Add a note so the customer knows what to fix.', { notes: 'Required for this decision.' })
      }
      let ownerId: number
      if (input.kind === 'user') {
        const doc = d.userDocuments.find((x) => x.id === input.id)
        if (!doc) throw new ApiError(404, 'Document not found.')
        doc.verificationStatus = input.decision
        doc.reviewNotes = input.notes?.trim() || null
        ownerId = doc.userId
      } else {
        const doc = d.companyDocuments.find((x) => x.id === input.id)
        if (!doc) throw new ApiError(404, 'Document not found.')
        doc.verificationStatus = input.decision
        doc.reviewNotes = input.notes?.trim() || null
        ownerId = d.companies.find((c) => c.id === doc.companyId)!.managerUserId
      }
      const message =
        input.decision === 'Approved'
          ? 'One of your documents was approved.'
          : `One of your documents was ${input.decision === 'Rejected' ? 'rejected' : 'returned for resubmission'}: ${input.notes}`
      notify(ownerId, `Document ${input.decision.toLowerCase()}`, message)
      const owner = d.users.find((u) => u.id === ownerId)!
      if (isUserVerified(ownerId) && owner.accountStatus === 'Pending') {
        owner.accountStatus = 'Active'
        notify(ownerId, 'Verification complete', 'Your account is verified. You can now book cars.')
      }
      log(admin.id, `Reviewed document: ${input.decision}`, input.kind === 'user' ? 'user_documents' : 'company_documents', input.id)
      save()
    })
  return apiRequest('/verification/reviews', { method: 'POST', body: input })
}
