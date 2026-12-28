import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import type { CreateCompanyInput, UpdateCompanyInput } from './companyValidation.js'

export interface CompanyRecord {
  id: number
  customerProfileId: number
  companyName: string
  registrationNumber: string | null
  address: string | null
  contactEmail: string | null
  contactPhone: string | null
}

export interface CompanySearchSummary {
  id: number
  companyName: string
  registrationNumber: string | null
  address: string | null
}

export interface CustomerProfileSummary {
  id: number
  userId: number
  customerType: 'Individual' | 'Company'
}

// Gets the customer profile of a user, or null.
export async function findCustomerProfileByUserId(
  userId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CustomerProfileSummary | null> {
  const { rows } = await client.query<CustomerProfileSummary>(
    `SELECT id, user_id AS "userId", customer_type AS "customerType"
     FROM customer_profiles
     WHERE user_id = $1`,
    [userId],
  )
  return rows[0] ?? null
}

// Gets the company that belongs to this customer profile, or null.
export async function findCompanyByCustomerProfileId(
  customerProfileId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyRecord | null> {
  const { rows } = await client.query<CompanyRecord>(
    `SELECT id,
            customer_profile_id AS "customerProfileId",
            company_name AS "companyName",
            registration_number AS "registrationNumber",
            address,
            contact_email AS "contactEmail",
            contact_phone AS "contactPhone"
     FROM companies
     WHERE customer_profile_id = $1`,
    [customerProfileId],
  )
  return rows[0] ?? null
}

// Gets one company, or null if it does not exist.
export async function findCompanyById(
  companyId: number,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyRecord | null> {
  const { rows } = await client.query<CompanyRecord>(
    `SELECT id,
            customer_profile_id AS "customerProfileId",
            company_name AS "companyName",
            registration_number AS "registrationNumber",
            address,
            contact_email AS "contactEmail",
            contact_phone AS "contactPhone"
     FROM companies
     WHERE id = $1`,
    [companyId],
  )
  return rows[0] ?? null
}

// Finds companies by their name or registration number, 20 at most.
export async function searchCompaniesByName(
  query: string,
  limit = 20,
  client: PoolClient | typeof pool = pool,
): Promise<CompanySearchSummary[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const pattern = `%${trimmed}%`
  const { rows } = await client.query<CompanySearchSummary>(
    `SELECT id,
            company_name AS "companyName",
            registration_number AS "registrationNumber",
            address
     FROM companies
     WHERE company_name ILIKE $1
        OR COALESCE(registration_number, '') ILIKE $1
     ORDER BY company_name ASC
     LIMIT $2`,
    [pattern, limit],
  )

  return rows
}

// Checks if this user is the owner of the company.
export async function canUserManageCompany(
  companyId: number,
  userId: number,
  client: PoolClient | typeof pool = pool,
): Promise<boolean> {
  const { rows } = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM companies c
       JOIN customer_profiles cp ON cp.id = c.customer_profile_id
       WHERE c.id = $1 AND cp.user_id = $2
     ) AS allowed`,
    [companyId, userId],
  )
  return rows[0]?.allowed ?? false
}

// Saves a new company and adds its owner as an active member.
export async function insertCompany(
  customerProfileId: number,
  userId: number,
  input: CreateCompanyInput,
  client: PoolClient,
): Promise<CompanyRecord> {
  const { rows } = await client.query<CompanyRecord>(
    `INSERT INTO companies (
       customer_profile_id,
       company_name,
       registration_number,
       address,
       contact_email,
       contact_phone
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id,
               customer_profile_id AS "customerProfileId",
               company_name AS "companyName",
               registration_number AS "registrationNumber",
               address,
               contact_email AS "contactEmail",
               contact_phone AS "contactPhone"`,
    [
      customerProfileId,
      input.companyName,
      input.registrationNumber ?? null,
      input.address ?? null,
      input.contactEmail ?? null,
      input.contactPhone ?? null,
    ],
  )

  const company = rows[0]

  // Keep owner present as an Active member if your app checks company_members
  await client.query(
    `INSERT INTO company_members (company_id, user_id, membership_status)
     VALUES ($1, $2, 'Active')
     ON CONFLICT (company_id, user_id) DO NOTHING`,
    [company.id, userId],
  )

  return company
}

// Updates only the fields that were sent.
export async function updateCompanyById(
  companyId: number,
  input: UpdateCompanyInput,
  client: PoolClient | typeof pool = pool,
): Promise<CompanyRecord | null> {
  const sets: string[] = []
  const values: unknown[] = []
  let idx = 1

  if (input.companyName !== undefined) {
    sets.push(`company_name = $${idx++}`)
    values.push(input.companyName)
  }
  if (input.registrationNumber !== undefined) {
    sets.push(`registration_number = $${idx++}`)
    values.push(input.registrationNumber)
  }
  if (input.address !== undefined) {
    sets.push(`address = $${idx++}`)
    values.push(input.address)
  }
  if (input.contactEmail !== undefined) {
    sets.push(`contact_email = $${idx++}`)
    values.push(input.contactEmail)
  }
  if (input.contactPhone !== undefined) {
    sets.push(`contact_phone = $${idx++}`)
    values.push(input.contactPhone)
  }

  if (sets.length === 0) {
    return findCompanyById(companyId, client)
  }

  values.push(companyId)

  const { rows } = await client.query<CompanyRecord>(
    `UPDATE companies
     SET ${sets.join(', ')}
     WHERE id = $${idx}
     RETURNING id,
               customer_profile_id AS "customerProfileId",
               company_name AS "companyName",
               registration_number AS "registrationNumber",
               address,
               contact_email AS "contactEmail",
               contact_phone AS "contactPhone"`,
    values,
  )

  return rows[0] ?? null
}