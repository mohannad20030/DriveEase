import { pool } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { canUserManageCompany, findCompanyByCustomerProfileId, findCompanyById, findCustomerProfileByUserId, insertCompany, searchCompaniesByName, updateCompanyById, type CompanyRecord, type CompanySearchSummary, } from './companyRepository.js'
import { listBookingsByCompanyId, listInvoicesByCompanyId, listPaymentsByCompanyId, type CompanyBookingRow, type CompanyInvoiceRow, type CompanyPaymentRow, } from './companyRecordsRepository.js'
import type { CreateCompanyInput, UpdateCompanyInput } from './companyValidation.js'

// Checks if the database refused a repeated value.
function isPgUniqueViolation(error: unknown): error is { code: string; constraint?: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
}

// Changes the "repeated value" error of the database into a clear 409 message.
function mapUniqueViolation(error: unknown): never {
  if (isPgUniqueViolation(error)) {
    if (error.constraint?.includes('registration_number')) {
      throw new HttpError(409, 'A company with this registration number already exists.', {
        registrationNumber: 'Registration number is already in use.',
      })
    }
    throw new HttpError(409, 'A company profile already exists for this account.', {
      customerProfileId: 'Company already exists.',
    })
  }
  throw error
}

// Gets the company that the user owns, or the one where they are an active member.
export async function getCompanyForUser(userId: number): Promise<CompanyRecord | null> {
  const profile = await findCustomerProfileByUserId(userId)
  if (profile) {
    const owned = await findCompanyByCustomerProfileId(profile.id)
    if (owned) {
      return owned
    }
  }

  // Fallback for active company members who are not the customer_profile owner
  const { rows } = await pool.query<CompanyRecord>(
    `SELECT c.id,
            c.customer_profile_id AS "customerProfileId",
            c.company_name AS "companyName",
            c.registration_number AS "registrationNumber",
            c.address,
            c.contact_email AS "contactEmail",
            c.contact_phone AS "contactPhone"
     FROM companies c
     JOIN company_members cm ON cm.company_id = c.id
     WHERE cm.user_id = $1
       AND cm.membership_status = 'Active'
     ORDER BY c.id ASC
     LIMIT 1`,
    [userId],
  )

  return rows[0] ?? null
}

// Creates a company. Only company accounts can do it, and only once.
export async function createCompanyForUser(
  userId: number,
  input: CreateCompanyInput,
): Promise<CompanyRecord> {
  const profile = await findCustomerProfileByUserId(userId)
  if (!profile) {
    throw new HttpError(403, 'Customer profile not found.')
  }
  if (profile.customerType !== 'Company') {
    throw new HttpError(403, 'Only Company customer accounts can create a company.')
  }

  const existing = await findCompanyByCustomerProfileId(profile.id)
  if (existing) {
    throw new HttpError(409, 'This customer profile already has a company.')
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const company = await insertCompany(profile.id, userId, input, client)
    await client.query('COMMIT')
    return company
  } catch (error) {
    await client.query('ROLLBACK')
    mapUniqueViolation(error)
  } finally {
    client.release()
  }
}

// Updates the company of this user, only if they are its owner.
export async function updateMyCompanyForUser(
  userId: number,
  input: UpdateCompanyInput,
): Promise<CompanyRecord> {
  const company = await getCompanyForUser(userId)
  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }

  const allowed = await canUserManageCompany(company.id, userId)
  if (!allowed) {
    throw new HttpError(403, 'You do not have permission to update this company.')
  }

  try {
    const updated = await updateCompanyById(company.id, input)
    if (!updated) {
      throw new HttpError(404, 'Company not found.')
    }
    return updated
  } catch (error) {
    mapUniqueViolation(error)
  }
}

// Updates the company with this id, only if this user is its owner.
export async function updateCompanyForUser(
  companyId: number,
  userId: number,
  input: UpdateCompanyInput,
): Promise<CompanyRecord> {
  const profile = await findCustomerProfileByUserId(userId)
  if (!profile || profile.customerType !== 'Company') {
    throw new HttpError(403, 'Only Company customer accounts can update a company.')
  }

  const existing = await findCompanyById(companyId)
  if (!existing) {
    throw new HttpError(404, 'Company not found.')
  }

  const allowed = await canUserManageCompany(companyId, userId)
  if (!allowed) {
    throw new HttpError(403, 'You do not have permission to update this company.')
  }

  try {
    const updated = await updateCompanyById(companyId, input)
    if (!updated) {
      throw new HttpError(404, 'Company not found.')
    }
    return updated
  } catch (error) {
    mapUniqueViolation(error)
  }
}

// Finds companies by name. An empty search returns nothing.
export async function searchCompaniesForUser(search: string): Promise<CompanySearchSummary[]> {
  const trimmed = search.trim()
  if (!trimmed) {
    return []
  }

  return searchCompaniesByName(trimmed, 20, pool)
}

// Only the admin and the owner can see the records of a company. Everyone else gets 403.
async function assertCompanyBillingAccess(
  companyId: number,
  userId: number,
  role?: string,
): Promise<void> {
  const existing = await findCompanyById(companyId)
  if (!existing) {
    throw new HttpError(404, 'Company not found.')
  }

  if (role === 'Admin') {
    return
  }

  const allowed = await canUserManageCompany(companyId, userId)
  if (!allowed) {
    throw new HttpError(403, 'You do not have permission to view this company’s records.')
  }
}

// Checks the access, then gets the bookings of the company.
export async function getCompanyBookingsForUser(
  companyId: number,
  userId: number,
  role?: string,
): Promise<CompanyBookingRow[]> {
  await assertCompanyBillingAccess(companyId, userId, role)
  return listBookingsByCompanyId(companyId)
}

// Checks the access, then gets the payments of the company.
export async function getCompanyPaymentsForUser(
  companyId: number,
  userId: number,
  role?: string,
): Promise<CompanyPaymentRow[]> {
  await assertCompanyBillingAccess(companyId, userId, role)
  return listPaymentsByCompanyId(companyId)
}

// Checks the access, then gets the invoices of the company.
export async function getCompanyInvoicesForUser(
  companyId: number,
  userId: number,
  role?: string,
): Promise<CompanyInvoiceRow[]> {
  await assertCompanyBillingAccess(companyId, userId, role)
  return listInvoicesByCompanyId(companyId)
}