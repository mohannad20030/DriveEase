import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import type { DocumentFile } from './userDocumentRepository.js'
import type { ReviewDecision, VerificationStatus } from './verificationPolicy.js'

export interface CompanyDocumentRow {
  id: number
  companyId: number
  documentType: string
  hasFile: boolean
  verificationStatus: VerificationStatus
  uploadedAt: string
  reviewNotes?: string | null
}

// Checks if this user is the owner of the company or an admin.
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

// Gets the user id of the company owner, to send them a notification.
export async function findCompanyOwnerUserId(
  client: PoolClient,
  companyId: number,
): Promise<number | null> {
  const { rows } = await client.query<{ userId: number }>(
    `SELECT customer_profiles.user_id AS "userId"
     FROM companies
     JOIN customer_profiles ON customer_profiles.id = companies.customer_profile_id
     WHERE companies.id = $1`,
    [companyId],
  )
  return rows[0]?.userId ?? null
}

interface NewCompanyDocument {
  companyId: number
  documentType: string
  file: DocumentFile
}

// Checks if this document is already approved or waiting. The company is locked, so nobody can upload it twice at
// the same moment.
export async function findOpenCompanyDocumentStatus(
  client: PoolClient,
  { companyId, documentType }: NewCompanyDocument,
): Promise<VerificationStatus | null> {
  await client.query('SELECT id FROM companies WHERE id = $1 FOR UPDATE', [companyId])
  const { rows } = await client.query<{ status: VerificationStatus; hasFile: boolean }>(
    `SELECT verification_status AS status, file_data IS NOT NULL AS "hasFile"
     FROM company_documents
     WHERE company_id = $1
       AND document_type = $2
     ORDER BY (verification_status = 'Approved') DESC, uploaded_at DESC, id DESC
     LIMIT 1`,
    [companyId, documentType],
  )
  const current = rows[0]
  const isWaiting = current?.status === 'Pending' && current.hasFile
  return current?.status === 'Approved' || isWaiting ? current.status : null
}

// Saves a company document in the database.
export async function createCompanyDocument(input: NewCompanyDocument, client?: PoolClient): Promise<CompanyDocumentRow> {
  const database = client ?? pool
  const { rows } = await database.query<CompanyDocumentRow>(
    `INSERT INTO company_documents (
       company_id,
       document_type,
       file_data,
       mime_type
     )
     VALUES ($1, $2, $3, $4)
     RETURNING
       id,
       company_id AS "companyId",
       document_type AS "documentType",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt"`,
    [input.companyId, input.documentType, input.file.data, input.file.mimeType],
  )

  const created = rows[0]
  if (!created) {
    throw new Error('Failed to insert company document.')
  }
  return created
}

// Gets the documents of a company, with the last note of the admin.
export async function findCompanyDocumentsByCompanyId(
  companyId: number,
  client?: PoolClient,
): Promise<CompanyDocumentRow[]> {
  const database = client ?? pool
  const { rows } = await database.query<CompanyDocumentRow>(
    `SELECT
       id,
       company_id AS "companyId",
       document_type AS "documentType",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt",
       (
         SELECT notes
         FROM verification_reviews
         WHERE company_document_id = company_documents.id
         ORDER BY reviewed_at DESC, id DESC
         LIMIT 1
       ) AS "reviewNotes"
     FROM company_documents
     WHERE company_id = $1
     ORDER BY uploaded_at DESC`,
    [companyId],
  )

  return rows
}

// Gets the file of a company document, or null.
export async function findCompanyDocumentFile(
  companyId: number,
  documentId: number,
): Promise<DocumentFile | null> {
  const { rows } = await pool.query<DocumentFile>(
    `SELECT file_data AS data, mime_type AS "mimeType"
     FROM company_documents
     WHERE id = $1 AND company_id = $2 AND file_data IS NOT NULL`,
    [documentId, companyId],
  )

  return rows[0] ?? null
}

// Locks the document, changes its status, and also returns the old status.
export async function lockAndUpdateCompanyDocumentStatus(
  client: PoolClient,
  input: {
    documentId: number
    status: ReviewDecision
  },
): Promise<(CompanyDocumentRow & { previousVerificationStatus: VerificationStatus }) | null> {
  const locked = await client.query<{ id: number; verificationStatus: VerificationStatus }>(
    `SELECT id, verification_status AS "verificationStatus"
     FROM company_documents WHERE id = $1 FOR UPDATE`,
    [input.documentId],
  )
  if (locked.rowCount === 0) return null

  const { rows } = await client.query<CompanyDocumentRow>(
    `UPDATE company_documents
     SET verification_status = $1
     WHERE id = $2
     RETURNING
       id,
       company_id AS "companyId",
       document_type AS "documentType",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt"`,
    [input.status, input.documentId],
  )

  return rows[0]
    ? { ...rows[0], previousVerificationStatus: locked.rows[0].verificationStatus }
    : null
}
