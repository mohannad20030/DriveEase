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
  uploadedAt: string
  reviewNotes?: string | null
}

// Saves a user document in the database.
export async function createUserDocument(input: {
  userId: number
  documentType: string
  documentSide?: 'Front' | 'Back'
  file: DocumentFile
}): Promise<UserDocumentRow> {
  const { rows } = await pool.query<UserDocumentRow>(
    `INSERT INTO user_documents (
       user_id,
       document_type,
       document_side,
       file_data,
       mime_type
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING
       id,
       user_id AS "userId",
       document_type AS "documentType",
       document_side AS "documentSide",
       file_data IS NOT NULL AS "hasFile",
       verification_status AS "verificationStatus",
       uploaded_at AS "uploadedAt"`,
    [
      input.userId,
      input.documentType,
      input.documentSide ?? null,
      input.file.data,
      input.file.mimeType,
    ],
  )

  const created = rows[0]
  if (!created) {
    throw new Error('Failed to insert user document.')
  }
  return created
}

// Gets the documents of a user, with the last note of the admin.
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

// Gets the file of a user document, or null.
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

// Locks the document, changes its status, and also returns the old status.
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
       uploaded_at AS "uploadedAt"`,
    [input.status, input.documentId],
  )

  return rows[0]
    ? { ...rows[0], previousVerificationStatus: locked.rows[0].verificationStatus }
    : null
}
