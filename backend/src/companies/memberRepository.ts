import { isVerifiedUser } from '../verification/verifiedUserSql.js'
import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export type MembershipStatus = 'Pending' | 'Active' | 'Rejected' | 'Removed'

export interface CompanyOwnerInfo {
  companyId: number
  ownerUserId: number
}

export interface CompanyMemberRow {
  userId: number
  fullName: string
  email: string | null
  membershipStatus: MembershipStatus
  isOwner: boolean
  docStatus: string | null
  isVerified: boolean
}

// Gets the owner of a company, or null if the company does not exist.
export async function findCompanyOwner(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyOwnerInfo | null> {
  const { rows } = await client.query<CompanyOwnerInfo>(
    `SELECT c.id AS "companyId",
            cp.user_id AS "ownerUserId"
     FROM companies c
     JOIN customer_profiles cp ON cp.id = c.customer_profile_id
     WHERE c.id = $1`,
    [companyId],
  )
  return rows[0] ?? null
}

export interface CompanyDriver {
  userId: number
  fullName: string
  isVerified: boolean
}

// Gets the id of the company that this user owns, or null.
export async function findOwnedCompanyId(userId: number): Promise<number | null> {
  const result = await pool.query<{ companyId: number }>(
    `SELECT companies.id AS "companyId"
     FROM companies
     JOIN customer_profiles ON customer_profiles.id = companies.customer_profile_id
     WHERE customer_profiles.user_id = $1`,
    [userId],
  )
  return result.rows[0]?.companyId ?? null
}

// Gets the active members of the company who can drive, and if their documents are approved.
export async function findCompanyDrivers(companyId: number, client?: PoolClient): Promise<CompanyDriver[]> {
  const database = client ?? pool
  const result = await database.query<CompanyDriver>(
    `SELECT
       users.id AS "userId",
       users.full_name AS "fullName",
       ${isVerifiedUser('users.id')} AS "isVerified"
     FROM company_members
     JOIN users ON users.id = company_members.user_id
     JOIN customer_profiles ON customer_profiles.user_id = users.id
     WHERE company_members.company_id = $1
       AND company_members.membership_status = 'Active'
       AND customer_profiles.customer_type = 'Individual'
     ORDER BY users.full_name, users.id`,
    [companyId],
  )
  return result.rows
}

// Saves a join request as Pending. Someone who is already active stays active.
export async function upsertJoinRequest(
  companyId: number,
  userId: number,
  client: PoolClient | typeof pool = pool,
): Promise<{ companyId: number; userId: number; membershipStatus: MembershipStatus }> {
  const { rows } = await client.query<{
    companyId: number
    userId: number
    membershipStatus: MembershipStatus
  }>(
    `INSERT INTO company_members (company_id, user_id, membership_status)
     VALUES ($1, $2, 'Pending')
     ON CONFLICT (company_id, user_id)
     DO UPDATE SET membership_status = CASE
       WHEN company_members.membership_status = 'Active' THEN 'Active'
       ELSE 'Pending'
     END
     RETURNING company_id AS "companyId",
               user_id AS "userId",
               membership_status AS "membershipStatus"`,
    [companyId, userId],
  )
  return rows[0]
}

// Changes the status of a member. Returns null if they are not in the company.
export async function setMemberStatus(
  companyId: number,
  targetUserId: number,
  status: Exclude<MembershipStatus, 'Pending'>,
  client: PoolClient | typeof pool = pool,
): Promise<{ companyId: number; userId: number; membershipStatus: MembershipStatus } | null> {
  const { rows } = await client.query<{
    companyId: number
    userId: number
    membershipStatus: MembershipStatus
  }>(
    `UPDATE company_members
     SET membership_status = $3
     WHERE company_id = $1 AND user_id = $2
     RETURNING company_id AS "companyId",
               user_id AS "userId",
               membership_status AS "membershipStatus"`,
    [companyId, targetUserId, status],
  )
  return rows[0] ?? null
}

// Gets all the members with the status of their documents, the owner first.
export async function listCompanyMembersWithDocs(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyMemberRow[]> {
  const { rows } = await client.query<CompanyMemberRow>(
    `WITH owner_info AS (
       SELECT cp.user_id AS owner_user_id
       FROM companies c
       JOIN customer_profiles cp ON cp.id = c.customer_profile_id
       WHERE c.id = $1
     ),
     member_union AS (
       SELECT owner_user_id AS user_id, 'Active'::varchar(20) AS membership_status, true AS is_owner
       FROM owner_info
       UNION
       SELECT cm.user_id, cm.membership_status, (cm.user_id = oi.owner_user_id) AS is_owner
       FROM company_members cm
       CROSS JOIN owner_info oi
       WHERE cm.company_id = $1
     ),
     latest_doc AS (
       SELECT DISTINCT ON (ud.user_id)
         ud.user_id,
         ud.verification_status AS doc_status
       FROM user_documents ud
       ORDER BY ud.user_id, ud.uploaded_at DESC, ud.id DESC
     )
     SELECT mu.user_id AS "userId",
            u.full_name AS "fullName",
            uc.email,
            mu.membership_status AS "membershipStatus",
            mu.is_owner AS "isOwner",
            ld.doc_status AS "docStatus",
            ${isVerifiedUser('u.id')} AS "isVerified"
     FROM member_union mu
     JOIN users u ON u.id = mu.user_id
     LEFT JOIN user_credentials uc ON uc.user_id = u.id
     LEFT JOIN latest_doc ld ON ld.user_id = u.id
     ORDER BY mu.is_owner DESC, u.full_name ASC, mu.user_id ASC`,
    [companyId],
  )
  return rows
}