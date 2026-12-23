import { pool } from '../db/database.js'

export interface UserDocumentRow {
  id: number
  userId: number
  documentType: string
  documentSide: 'Front' | 'Back' | null
  fileUrl: string
  verificationStatus: 'Pending' | 'Approved' | 'Rejected' | 'Resubmission Required'
  expiryDate: string | null
  uploadedAt: string
}

export interface CompanyDocumentRow {
  id: number
  companyId: number
  documentType: string
  fileUrl: string
  verificationStatus: 'Pending' | 'Approved' | 'Rejected' | 'Resubmission Required'
  uploadedAt: string
}

export async function createUserDocument(input: {
  userId: number
  documentType: string
  documentSide?: 'Front' | 'Back'
  fileUrl: string
  expiryDate?: string
}): Promise<UserDocumentRow> {
  const { rows } = await pool.query<UserDocumentRow>(
    `INSERT INTO user_documents (
       user_id,
       document_type,
       document_side,
       file_url,
       expiry_date
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_url AS "fileUrl",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt"`,
    [
      input.userId,
      input.documentType,
      input.documentSide ?? null,
      input.fileUrl,
      input.expiryDate ?? null,
    ],
  )

  const created = rows[0]
  if (!created) {
    throw new Error('Failed to insert user document.')
  }
  return created
}

export async function findUserDocumentsByUserId(
  userId: number,
): Promise<UserDocumentRow[]> {
  const { rows } = await pool.query<UserDocumentRow>(
    `SELECT
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_url AS "fileUrl",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt"
     FROM user_documents
     WHERE user_id = $1
     ORDER BY uploaded_at DESC`,
    [userId],
  )

  return rows
}

export async function isCompanyManager(
  companyId: number,
  userId: number,
  userRole: string,
): Promise<boolean> {
  if (userRole === 'Admin') return true

  const { rows } = await pool.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM companies c
       JOIN customer_profiles cp ON cp.id = c.customer_profile_id
       WHERE c.id = $1 AND cp.user_id = $2
     ) AS allowed`,
    [companyId, userId],
  )

  return Boolean(rows[0]?.allowed)
}

export async function createCompanyDocument(input: {
  companyId: number
  documentType: string
  fileUrl: string
}): Promise<CompanyDocumentRow> {
  const { rows } = await pool.query<CompanyDocumentRow>(
    `INSERT INTO company_documents (
       company_id,
       document_type,
       file_url
     )
     VALUES ($1, $2, $3)
     RETURNING
       id,
       company_id AS "companyId",
       document_type AS "documentType",
       file_url AS "fileUrl",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt"`,
    [input.companyId, input.documentType, input.fileUrl],
  )

  const created = rows[0]
  if (!created) {
    throw new Error('Failed to insert company document.')
  }
  return created
}

export async function findCompanyDocumentsByCompanyId(
  companyId: number,
): Promise<CompanyDocumentRow[]> {
  const { rows } = await pool.query<CompanyDocumentRow>(
    `SELECT
       id,
       company_id AS "companyId",
       document_type AS "documentType",
       file_url AS "fileUrl",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt"
     FROM company_documents
     WHERE company_id = $1
     ORDER BY uploaded_at DESC`,
    [companyId],
  )

  return rows
}