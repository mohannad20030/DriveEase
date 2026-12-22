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
    ]
  )

  return rows[0]
}

export async function findUserDocumentsByUserId(
  userId: number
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
    [userId]
  )

  return rows
}