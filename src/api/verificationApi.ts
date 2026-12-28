import { ApiError, apiRequest, downloadFile } from './client'
import type { Paginated } from '../types/api'
import type { CompanyDocument, PendingDocument, ReviewInput, UploadDocumentInput, UserDocument, VerificationStatus, } from '../types/document'
import { shrinkDocument } from '../utils/shrinkPhoto'

const MAX_UPLOAD_MB = 5
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

// Checks the type and the size of a file. Returns the problem, or null if it is fine.
export function validateUpload(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return 'Upload a JPG, PNG, WEBP or PDF file.'
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `The file must be smaller than ${MAX_UPLOAD_MB} MB.`
  return null
}

// Puts the file and its details in a form that can be uploaded.
async function toFormData(input: UploadDocumentInput): Promise<FormData> {
  const form = new FormData()
  form.append('file', await shrinkDocument(input.file))
  form.append('documentType', input.documentType)
  if (input.documentSide) form.append('documentSide', input.documentSide)
  return form
}

// Gets the documents of the logged-in user.
export function getMyDocuments(): Promise<UserDocument[]> {
  return apiRequest('/documents/me')
}

// Checks the file, then uploads it as a document of the user.
export async function uploadMyDocument(input: UploadDocumentInput): Promise<UserDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  return apiRequest('/documents', { method: 'POST', body: await toFormData(input) })
}

// Downloads the file of a user document.
export function getUserDocumentFile(documentId: number): Promise<Blob> {
  return downloadFile(`/documents/${documentId}/file`)
}

// Downloads the file of a company document.
export function getCompanyDocumentFile(companyId: number, documentId: number): Promise<Blob> {
  return downloadFile(`/companies/${companyId}/documents/${documentId}/file`)
}

// Gets the documents of a company.
export async function getCompanyDocuments(companyId: number): Promise<CompanyDocument[]> {
  const response = await apiRequest<{ documents: CompanyDocument[] }>(`/companies/${companyId}/documents`)
  return response.documents
}

// Checks the file, then uploads it as a document of the company.
export async function uploadCompanyDocument(
  companyId: number,
  input: UploadDocumentInput,
): Promise<CompanyDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  return apiRequest(`/companies/${companyId}/documents`, { method: 'POST', body: await toFormData(input) })
}

export interface DocumentQuery {
  page?: number
  limit?: number
  search?: string
  status?: VerificationStatus | ''
  kind?: 'user' | 'company' | ''
}

type BackendReviewAction = 'approve' | 'reject' | 'resubmit'

// Changes the decision to the word that the backend expects.
function decisionToAction(decision: ReviewInput['decision']): BackendReviewAction {
  switch (decision) {
    case 'Approved':
      return 'approve'
    case 'Rejected':
      return 'reject'
    case 'Resubmission Required':
      return 'resubmit'
  }
}

// Gets the documents for the admin, then searches in them and makes the pages in the browser.
export async function listDocumentsForReview(
  query: DocumentQuery,
): Promise<Paginated<PendingDocument>> {
  const page = query.page ?? 1
  const limit = query.limit ?? 20
  const statusFilter = query.status || 'Pending'

  const response = await apiRequest<{ documents?: PendingDocument[] } | PendingDocument[]>(
    '/documents/admin/documents/pending',
    { query: { status: statusFilter } },
  )

  const rawItems = Array.isArray(response) ? response : (response.documents ?? [])
  const normalizedSearch = query.search?.trim().toLowerCase() ?? ''

  const filtered = rawItems.filter((item) => {
    if (query.kind && item.kind !== query.kind) return false
    if (query.status && item.verificationStatus !== query.status) return false
    if (!normalizedSearch) return true

    const haystack = [
      item.documentType,
      item.documentSide ?? '',
      item.verificationStatus,
      item.ownerName,
      item.ownerEmail ?? '',
    ]
      .join(' ')
      .toLowerCase()

    return haystack.includes(normalizedSearch)
  })

  const total = filtered.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * limit

  return {
    data: filtered.slice(start, start + limit),
    page: safePage,
    limit,
    totalPages,
    total,
  }
}

// Sends the decision of the admin about a document.
export async function reviewDocument(input: ReviewInput): Promise<void> {
  await apiRequest('/documents/admin/documents/review', {
    method: 'POST',
    body: {
      kind: input.kind,
      documentId: input.id,
      action: decisionToAction(input.decision),
      notes: input.notes ?? null,
    },
  })
}