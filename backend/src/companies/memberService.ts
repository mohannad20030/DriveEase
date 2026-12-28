import { findPublicUserById } from '../auth/authRepository.js'
import { pool } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import type { VerificationStatus } from '../verification/verificationPolicy.js'
import { canUserManageCompany } from './companyRepository.js'
import { findCompanyDrivers, findCompanyOwner, findOwnedCompanyId, listCompanyMembersWithDocs, setMemberStatus, upsertJoinRequest, type CompanyDriver, type MembershipStatus, } from './memberRepository.js'

export interface CompanyMemberDTO {
  userId: number
  fullName: string
  email: string | null
  membershipStatus: MembershipStatus
  isOwner: boolean
  isVerified: boolean
  verificationStatus: VerificationStatus | 'Unverified'
}

export interface MyMembershipDTO {
  companyId: number
  companyName: string
  membershipStatus: MembershipStatus
  isOwner: boolean
}

const VALID_DOC_STATUSES: VerificationStatus[] = [
  'Pending',
  'Approved',
  'Rejected',
  'Resubmission Required',
]

// Returns the document status, or Unverified if there is no document.
function normalizeDocStatus(raw: string | null): VerificationStatus | 'Unverified' {
  if (raw && (VALID_DOC_STATUSES as string[]).includes(raw)) {
    return raw as VerificationStatus
  }
  return 'Unverified'
}

// Gets the companies of this user, and if they are the owner of each one.
export async function getMyMemberships(userId: number): Promise<MyMembershipDTO[]> {
  const { rows } = await pool.query<{
    companyId: number
    companyName: string
    membershipStatus: MembershipStatus
    ownerUserId: number
  }>(
    `SELECT c.id AS "companyId",
            c.company_name AS "companyName",
            cm.membership_status AS "membershipStatus",
            cp.user_id AS "ownerUserId"
     FROM company_members cm
     JOIN companies c ON c.id = cm.company_id
     JOIN customer_profiles cp ON cp.id = c.customer_profile_id
     WHERE cm.user_id = $1
     ORDER BY c.company_name ASC`,
    [userId],
  )

  return rows.map((row) => ({
    companyId: row.companyId,
    companyName: row.companyName,
    membershipStatus: row.membershipStatus,
    isOwner: row.ownerUserId === userId,
  }))
}

// Asks to join a company. The owner is already a member.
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

// Gets the members, only for the owner of the company or an admin.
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
    const allowed = await canUserManageCompany(companyId, requesterUserId)
    if (!allowed) {
      throw new HttpError(403, 'You do not have permission to view this company’s members.')
    }
  }

  const rows = await listCompanyMembersWithDocs(companyId)

  return rows.map((row) => ({
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    membershipStatus: row.membershipStatus,
    isOwner: row.isOwner,
    isVerified: row.isVerified,
    verificationStatus: normalizeDocStatus(row.docStatus),
  }))
}

// A company gets its members as drivers. One person gets only themselves.
export async function getEligibleDrivers(userId: number): Promise<CompanyDriver[]> {
  const companyId = await findOwnedCompanyId(userId)
  if (companyId !== null) {
    return findCompanyDrivers(companyId)
  }

  const user = await findPublicUserById(userId)
  if (!user) return []
  return [{ userId, fullName: user.fullName, isVerified: user.isVerified }]
}

// The owner accepts, rejects or removes a member. The owner cannot be removed.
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

  const allowed = await canUserManageCompany(companyId, actorUserId)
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