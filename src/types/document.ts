export type VerificationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Resubmission Required'
export type ReviewDecision = 'Approved' | 'Rejected' | 'Resubmission Required'
export type UserDocumentType = 'National ID' | 'Passport' | 'Driving License'
export type DocumentSide = 'Front' | 'Back'

export interface UserDocument {
  id: number
  userId: number
  documentType: UserDocumentType
  documentSide: DocumentSide | null
  fileUrl: string
  verificationStatus: VerificationStatus
  expiryDate: string | null
  uploadedAt: string
  reviewNotes?: string | null
}

export interface CompanyDocument {
  id: number
  companyId: number
  documentType: string
  fileUrl: string
  verificationStatus: VerificationStatus
  uploadedAt: string
  reviewNotes?: string | null
}

export interface PendingDocument {
  kind: 'user' | 'company'
  id: number
  ownerName: string
  ownerEmail: string
  documentType: string
  documentSide: DocumentSide | null
  fileUrl: string
  expiryDate: string | null
  verificationStatus: VerificationStatus
  uploadedAt: string
}

export interface ReviewInput {
  kind: 'user' | 'company'
  id: number
  decision: ReviewDecision
  notes?: string
}

export interface UploadDocumentInput {
  documentType: string
  documentSide?: DocumentSide | null
  expiryDate?: string | null
  file: File
}
