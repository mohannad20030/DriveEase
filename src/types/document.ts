export type VerificationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Resubmission Required'
export type ReviewDecision = 'Approved' | 'Rejected' | 'Resubmission Required'
export type UserDocumentType = 'National ID' | 'Passport' | 'Driving License'
export type DocumentSide = 'Front' | 'Back'

export interface UserDocument {
  id: number
  userId: number
  documentType: UserDocumentType
  documentSide: DocumentSide | null
  hasFile: boolean
  verificationStatus: VerificationStatus
  uploadedAt: string
  reviewNotes?: string | null
}

export interface CompanyDocument {
  id: number
  companyId: number
  documentType: string
  hasFile: boolean
  verificationStatus: VerificationStatus
  uploadedAt: string
  reviewNotes?: string | null
}

export interface PendingDocument {
  kind: 'user' | 'company'
  id: number
  ownerId: number | null
  companyId: number | null
  ownerName: string
  ownerEmail: string | null
  documentType: string
  documentSide: DocumentSide | null
  hasFile: boolean
  verificationStatus: VerificationStatus
  uploadedAt: string
}

export interface DocumentOwner {
  key: string
  kind: 'user' | 'company'
  name: string
  email: string | null
  documents: PendingDocument[]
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
  file: File
}
