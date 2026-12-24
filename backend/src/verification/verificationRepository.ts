import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import type { ReviewDecision, VerificationStatus } from './verificationPolicy.js'

export interface DocumentFile {
  data: Buffer
  mimeType: string
}

export interface UserDocumentRow {
  id: number
  userId: number
  documentType: string
  documentSide: 'Front' | 'Back' | null
  hasFile: boolean
  verificationStatus: VerificationStatus
  expiryDate: string | null
  uploadedAt: string
  reviewNotes?: string | null
}

export interface CompanyDocumentRow {
  id: number
  companyId: number
  documentType: string
  hasFile: boolean
  verificationStatus: VerificationStatus
  uploadedAt: string
  reviewNotes?: string | null
}

export interface PendingDocumentQueueItem {
  kind: 'user' | 'company'
  id: number
  ownerId: number | null
  companyId: number | null
  ownerName: string
  ownerEmail: string | null
  documentType: string
  documentSide: 'Front' | 'Back' | null
  verificationStatus: VerificationStatus
  expiryDate: string | null
  uploadedAt: string
  hasFile: boolean
}

export async function createUserDocument(input: {
  userId: number
  documentType: string
  documentSide?: 'Front' | 'Back'
  file: DocumentFile
  expiryDate?: string
}): Promise<UserDocumentRow> {
  const { rows } = await pool.query<UserDocumentRow>(
    `INSERT INTO user_documents (
       user_id,
       document_type,
       document_side,
       file_data,
       mime_type,
       expiry_date
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt"`,
    [
      input.userId,
      input.documentType,
      input.documentSide ?? null,
      input.file.data,
      input.file.mimeType,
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
  client?: PoolClient,
): Promise<UserDocumentRow[]> {
  const database = client ?? pool
  const { rows } = await database.query<UserDocumentRow>(
    `SELECT
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt",
       (
         SELECT notes
         FROM verification_reviews
         WHERE document_id = user_documents.id
         ORDER BY reviewed_at DESC, id DESC
         LIMIT 1
       ) AS "reviewNotes"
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
  file: DocumentFile
}): Promise<CompanyDocumentRow> {
  const { rows } = await pool.query<CompanyDocumentRow>(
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

export async function findUserDocumentFile(
  documentId: number,
): Promise<(DocumentFile & { userId: number }) | null> {
  const { rows } = await pool.query<DocumentFile & { userId: number }>(
    `SELECT user_id AS "userId", file_data AS data, mime_type AS "mimeType"
     FROM user_documents
     WHERE id = $1 AND file_data IS NOT NULL`,
    [documentId],
  )

  return rows[0] ?? null
}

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

export async function listPendingDocuments(
  status: VerificationStatus = 'Pending',
): Promise<PendingDocumentQueueItem[]> {
  const { rows } = await pool.query<PendingDocumentQueueItem>(
    `SELECT
       kind,
       id,
       owner_id AS "ownerId",
       company_id AS "companyId",
       owner_name AS "ownerName",
       owner_email AS "ownerEmail",
       document_type AS "documentType",
       document_side AS "documentSide",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt",
       has_file AS "hasFile"
     FROM (
       SELECT
         'user'::text AS kind,
         ud.id,
         ud.user_id AS owner_id,
         NULL::int AS company_id,
         u.full_name AS owner_name,
         uc.email AS owner_email,
         ud.document_type,
         ud.document_side,
         ud.verification_status,
         ud.expiry_date,
         ud.uploaded_at,
         ud.file_data IS NOT NULL AS has_file
       FROM user_documents ud
       JOIN users u ON u.id = ud.user_id
       LEFT JOIN user_credentials uc ON uc.user_id = u.id
       WHERE ud.verification_status = $1

       UNION ALL

       SELECT
         'company'::text AS kind,
         cd.id,
         NULL::int AS owner_id,
         cd.company_id,
         c.company_name AS owner_name,
         COALESCE(c.contact_email, uc.email) AS owner_email,
         cd.document_type,
         NULL::varchar AS document_side,
         cd.verification_status,
         NULL::date AS expiry_date,
         cd.uploaded_at,
         cd.file_data IS NOT NULL AS has_file
       FROM company_documents cd
       JOIN companies c ON c.id = cd.company_id
       JOIN customer_profiles cp ON cp.id = c.customer_profile_id
       LEFT JOIN user_credentials uc ON uc.user_id = cp.user_id
       WHERE cd.verification_status = $1
     ) queue
     ORDER BY uploaded_at ASC, id ASC`,
    [status],
  )

  return rows
}

export async function lockAndUpdateUserDocumentStatus(
  client: PoolClient,
  input: {
    documentId: number
    status: ReviewDecision
  },
): Promise<(UserDocumentRow & { previousVerificationStatus: VerificationStatus }) | null> {
  const locked = await client.query<{ id: number; verificationStatus: VerificationStatus }>(
    `SELECT id, verification_status AS "verificationStatus"
     FROM user_documents WHERE id = $1 FOR UPDATE`,
    [input.documentId],
  )
  if (locked.rowCount === 0) return null

  const { rows } = await client.query<UserDocumentRow>(
    `UPDATE user_documents
     SET verification_status = $1
     WHERE id = $2
     RETURNING
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       expiry_date::text AS "expiryDate",
       uploaded_at AS "uploadedAt"`,
    [input.status, input.documentId],
  )

  return rows[0]
    ? { ...rows[0], previousVerificationStatus: locked.rows[0].verificationStatus }
    : null
}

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

export async function insertVerificationReview(
  client: PoolClient,
  input: {
    kind: 'user' | 'company'
    documentId: number
    adminId: number
    decision: ReviewDecision
    notes: string | null
  },
): Promise<{ id: number; reviewedAt: string }> {
  const userDocId = input.kind === 'user' ? input.documentId : null
  const companyDocId = input.kind === 'company' ? input.documentId : null

  const { rows } = await client.query<{ id: number; reviewedAt: string }>(
    `INSERT INTO verification_reviews (
       document_id,
       company_document_id,
       admin_id,
       decision,
       notes
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, reviewed_at AS "reviewedAt"`,
    [userDocId, companyDocId, input.adminId, input.decision, input.notes],
  )

  const review = rows[0]
  if (!review) {
    throw new Error('Failed to insert verification review.')
  }
  return review
}
