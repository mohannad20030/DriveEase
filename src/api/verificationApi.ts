import { ApiError, apiRequest } from './client'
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

function toFormData(input: UploadDocumentInput): FormData {
  const form = new FormData()
  form.append('file', input.file)
  form.append('documentType', input.documentType)
  if (input.documentSide) form.append('documentSide', input.documentSide)
  if (input.expiryDate) form.append('expiryDate', input.expiryDate)
  return form
}

export function getMyDocuments(): Promise<UserDocument[]> {
  return apiRequest('/documents/me')
}

export async function uploadMyDocument(input: UploadDocumentInput): Promise<UserDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  return apiRequest('/documents', { method: 'POST', body: toFormData(input) })
}

export function getCompanyDocuments(companyId: number): Promise<CompanyDocument[]> {
  return apiRequest(`/companies/${companyId}/documents`)
}

export async function uploadCompanyDocument(
  companyId: number,
  input: UploadDocumentInput,
): Promise<CompanyDocument> {
  const problem = validateUpload(input.file)
  if (problem) throw new ApiError(400, problem)
  return apiRequest(`/companies/${companyId}/documents`, { method: 'POST', body: toFormData(input) })
}

export interface DocumentQuery {
  page?: number
  limit?: number
  search?: string
  status?: VerificationStatus | ''
  kind?: 'user' | 'company' | ''
}

export function listDocumentsForReview(query: DocumentQuery): Promise<Paginated<PendingDocument>> {
  return apiRequest('/verification/documents', { query: { ...query } })
}

export function reviewDocument(input: ReviewInput): Promise<void> {
  return apiRequest('/verification/reviews', { method: 'POST', body: input })
}