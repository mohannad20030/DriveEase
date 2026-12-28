export type ReviewAction = 'approve' | 'reject' | 'resubmit'
export type VerificationStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Resubmission Required'
export type ReviewDecision = Exclude<VerificationStatus, 'Pending'>

export const ACTION_TO_STATUS: Record<ReviewAction, ReviewDecision> = {
  approve: 'Approved',
  reject: 'Rejected',
  resubmit: 'Resubmission Required',
}

interface DocumentVersion {
  id: number
  documentType: string
  documentSide?: string | null
  verificationStatus: VerificationStatus
  uploadedAt: string
}

// Checks which of two versions of the same document we should show: the approved one, or else the newest one.
function isBetterVersion(first: DocumentVersion, second: DocumentVersion): boolean {
  if (isApproved(first) !== isApproved(second)) return isApproved(first)

  const firstTime = new Date(first.uploadedAt).getTime()
  const secondTime = new Date(second.uploadedAt).getTime()
  return firstTime === secondTime ? first.id > second.id : firstTime > secondTime
}

// Keeps one version of each document, so an old refused file is not shown next to the new one.
export function keepCurrentDocuments<T extends DocumentVersion>(documents: T[], getOwner: (document: T) => string = () => ''): T[] {
  const currentDocuments = new Map<string, T>()

  for (const document of documents) {
    const key = [getOwner(document), document.documentType, document.documentSide].join('|')
    const best = currentDocuments.get(key)
    if (!best || isBetterVersion(document, best)) currentDocuments.set(key, document)
  }
  return documents.filter((document) => [...currentDocuments.values()].includes(document))
}

// Checks if a document is approved.
export function isApproved(document: { verificationStatus: VerificationStatus }): boolean {
  return document.verificationStatus === 'Approved'
}
