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

function parseExpiryDate(value: string | Date): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  const trimmed = value.trim()
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1])
    const month = Number(dateOnlyMatch[2]) - 1
    const day = Number(dateOnlyMatch[3])
    // End-of-day UTC so a document expiring on 2026-12-23 stays valid through that date
    return new Date(Date.UTC(year, month, day, 23, 59, 59, 999))
  }

  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function isVerified(
  doc:
    | { verificationStatus: VerificationStatus; expiryDate?: string | Date | null }
    | null
    | undefined,
  now: Date = new Date(),
): boolean {
  if (!doc || doc.verificationStatus !== 'Approved') return false

  if (doc.expiryDate != null) {
    const expiry = parseExpiryDate(doc.expiryDate)
    if (!expiry || expiry <= now) return false
  }

  return true
}