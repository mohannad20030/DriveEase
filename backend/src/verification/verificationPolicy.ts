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

export function isApproved(document: { verificationStatus: VerificationStatus }): boolean {
  return document.verificationStatus === 'Approved'
}
