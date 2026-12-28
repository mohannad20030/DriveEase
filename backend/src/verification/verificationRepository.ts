import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import type { ReviewDecision, VerificationStatus } from './verificationPolicy.js'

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
  uploadedAt: string
  hasFile: boolean
}

// Gets the user and company documents with this status, the oldest first. No status means every document.
export async function listPendingDocuments(
  status: VerificationStatus | null = 'Pending',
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
         ud.uploaded_at,
         ud.file_data IS NOT NULL AS has_file
       FROM user_documents ud
       JOIN users u ON u.id = ud.user_id
       LEFT JOIN user_credentials uc ON uc.user_id = u.id
       WHERE ($1::text IS NULL OR ud.verification_status = $1)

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
         cd.uploaded_at,
         cd.file_data IS NOT NULL AS has_file
       FROM company_documents cd
       JOIN companies c ON c.id = cd.company_id
       JOIN customer_profiles cp ON cp.id = c.customer_profile_id
       LEFT JOIN user_credentials uc ON uc.user_id = cp.user_id
       WHERE ($1::text IS NULL OR cd.verification_status = $1)
     ) queue
     ORDER BY uploaded_at ASC, id ASC`,
    [status],
  )

  return rows
}

// Saves the decision of the admin, with the note.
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
