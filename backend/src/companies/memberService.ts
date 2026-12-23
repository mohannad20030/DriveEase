import { HttpError } from '../errors/httpError.js'
import { isVerified, type VerificationStatus } from '../verification/verificationPolicy.js'
import {
  findCompanyOwner,
  isActiveCompanyManager,
  listCompanyMembersWithDocs,
  setMemberStatus,
  upsertJoinRequest,
  type MembershipStatus,
} from './memberRepository.js'

export interface CompanyMemberDTO {
  userId: number
  fullName: string
  email: string | null
  membershipStatus: MembershipStatus
  isOwner: boolean
  isVerified: boolean
  verificationStatus: VerificationStatus | 'Unverified'
  expiryDate: string | null
}

const VALID_DOC_STATUSES: VerificationStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Resubmission Required',
]

function normalizeDocStatus(raw: string | null): VerificationStatus | 'Unverified' {
  if (raw && (VALID_DOC_STATUSES as string[]).includes(raw)) {
    return raw as VerificationStatus
  }
  return 'Unverified'
}

function toIsoDateString(value: string | Date | null): string | null {
  if (!value) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return value
}

export async function requestJoinCompany(companyId: number, userId: number) {
  const owner = await findCompanyOwner(companyId)
  if (!owner) {
    throw new HttpError(404, 'Company not found.')
  }

  if (owner.ownerUserId === userId) {
    return {
      companyId,
      userId,
      membershipStatus: 'Active' as MembershipStatus,
      alreadyMember: true,
    }
  }

  const membership = await upsertJoinRequest(companyId, userId)
  return {
    ...membership,
    alreadyMember: membership.membershipStatus === 'Active',
  }
}

export async function getCompanyMembers(
  companyId: number,
  requesterUserId: number,
  isAdmin = false,
): Promise<CompanyMemberDTO[]> {
  const owner = await findCompanyOwner(companyId)
  if (!owner) {
    throw new HttpError(404, 'Company not found.')
  }

  if (!isAdmin) {
    const allowed = await isActiveCompanyManager(companyId, requesterUserId)
    if (!allowed) {
      throw new HttpError(403, 'You do not have permission to view this company’s members.')
    }
  }

  const rows = await listCompanyMembersWithDocs(companyId)
  const now = new Date()

  return rows.map((row) => {
    const docStatus = normalizeDocStatus(row.docStatus)
    const expiryDate = toIsoDateString(row.docExpiryDate)
    const verified =
      docStatus === 'Approved'
        ? isVerified({ verificationStatus: 'Approved', expiryDate }, now)
        : false

    return {
      userId: row.userId,
      fullName: row.fullName,
      email: row.email,
      membershipStatus: row.membershipStatus,
      isOwner: row.isOwner,
      isVerified: verified,
      verificationStatus: docStatus,
      expiryDate,
    }
  })
}

export async function updateCompanyMemberStatus(
  companyId: number,
  actorUserId: number,
  targetUserId: number,
  status: Exclude<MembershipStatus, 'Pending'>,
) {
  const owner = await findCompanyOwner(companyId)
  if (!owner) {
    throw new HttpError(404, 'Company not found.')
  }

  const allowed = await isActiveCompanyManager(companyId, actorUserId)
  if (!allowed) {
    throw new HttpError(403, 'Only company managers can update member status.')
  }

  if (targetUserId === owner.ownerUserId && status !== 'Active') {
    throw new HttpError(400, 'Cannot remove or reject the company owner.')
  }

  const updated = await setMemberStatus(companyId, targetUserId, status)
  if (!updated) {
    throw new HttpError(404, 'Company member not found.')
  }

  return updated
}