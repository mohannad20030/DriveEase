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

// Checks if a document is approved.
export function isApproved(document: { verificationStatus: VerificationStatus }): boolean {
  return document.verificationStatus === 'Approved'
}
