import type { PoolClient } from 'pg'
import type { MembershipStatus } from './memberRepository.js'

export interface InvitedPerson {
  userId: number
  fullName: string
  email: string
  customerType: 'Individual' | 'Company'
  accountStatus: string
}

// Locks the company, so two invitations cannot be sent at the same moment, and returns its name.
export async function lockCompanyName(client: PoolClient, companyId: number): Promise<string> {
  const result = await client.query<{ companyName: string }>(
    `SELECT company_name AS "companyName" FROM companies WHERE id = $1 FOR UPDATE`,
    [companyId],
  )
  return result.rows[0].companyName
}

// Counts the seconds since the owner sent the last invitation, or returns null if there is none.
export async function secondsSinceLastInvitation(client: PoolClient, ownerId: number): Promise<number | null> {
  const result = await client.query<{ seconds: number | null }>(
    `SELECT EXTRACT(EPOCH FROM NOW() - MAX(created_at))::float AS seconds
     FROM activity_logs
     WHERE user_id = $1 AND action = 'DRIVER_INVITED'`,
    [ownerId],
  )
  return result.rows[0].seconds
}

// Finds a customer by email, or returns null.
export async function findCustomerByEmail(client: PoolClient, email: string): Promise<InvitedPerson | null> {
  const result = await client.query<InvitedPerson>(
    `SELECT
       users.id AS "userId",
       users.full_name AS "fullName",
       user_credentials.email,
       customer_profiles.customer_type AS "customerType",
       users.account_status AS "accountStatus"
     FROM user_credentials
     JOIN users ON users.id = user_credentials.user_id
     JOIN customer_profiles ON customer_profiles.user_id = users.id
     WHERE user_credentials.email = $1 AND users.role = 'Customer'`,
    [email],
  )
  return result.rows[0] ?? null
}

// Gets the status of a person in the company, or null if they were never invited.
export async function findMembershipStatus(
  client: PoolClient,
  companyId: number,
  userId: number,
): Promise<MembershipStatus | null> {
  const result = await client.query<{ status: MembershipStatus }>(
    `SELECT membership_status AS status FROM company_members WHERE company_id = $1 AND user_id = $2`,
    [companyId, userId],
  )
  return result.rows[0]?.status ?? null
}

// Saves the invitation. It stays Pending until the person answers.
export async function saveInvitation(client: PoolClient, companyId: number, person: InvitedPerson, ownerId: number): Promise<void> {
  await client.query(
    `INSERT INTO company_members (company_id, user_id, membership_status)
     VALUES ($1, $2, 'Pending')
     ON CONFLICT (company_id, user_id) DO UPDATE SET membership_status = 'Pending'`,
    [companyId, person.userId],
  )
  await client.query(
    `INSERT INTO activity_logs (user_id, action, entity, entity_id)
     VALUES ($1, 'DRIVER_INVITED', 'company_members', $2)`,
    [ownerId, person.userId],
  )
}

// Saves the answer. Returns false if there is no open invitation.
export async function saveAnswer(client: PoolClient, companyId: number, userId: number, accept: boolean): Promise<boolean> {
  const result = await client.query(
    `UPDATE company_members
     SET membership_status = $3
     WHERE company_id = $1 AND user_id = $2 AND membership_status = 'Pending'`,
    [companyId, userId, accept ? 'Active' : 'Rejected'],
  )
  return result.rowCount === 1
}

// Gets the owner of the company and the name of the invited person, for the notification.
export async function findOwnerAndName(
  client: PoolClient,
  companyId: number,
  userId: number,
): Promise<{ ownerId: number; fullName: string }> {
  const result = await client.query<{ ownerId: number; fullName: string }>(
    `SELECT
       customer_profiles.user_id AS "ownerId",
       (SELECT full_name FROM users WHERE id = $2) AS "fullName"
     FROM companies
     JOIN customer_profiles ON customer_profiles.id = companies.customer_profile_id
     WHERE companies.id = $1`,
    [companyId, userId],
  )
  return result.rows[0]
}
