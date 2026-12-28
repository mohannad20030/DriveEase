import { z } from 'zod'

const USER_DOCUMENT_TYPES = ['National ID', 'Passport', 'Driving License'] as const
const COMPANY_DOCUMENT_TYPES = ['Commercial Registration', 'Tax Certificate', 'Authorization Letter', 'Other'] as const

export const uploadUserDocumentSchema = z
  .object({
    documentType: z.enum(USER_DOCUMENT_TYPES, { error: `Choose one of: ${USER_DOCUMENT_TYPES.join(', ')}.` }),
    documentSide: z.enum(['Front', 'Back']).optional(),
  })
  .refine((input) => input.documentType === 'Passport' || input.documentSide !== undefined, {
    path: ['documentSide'],
    error: 'Choose the front or the back.',
  })
  .refine((input) => input.documentType !== 'Passport' || input.documentSide === undefined, {
    path: ['documentSide'],
    error: 'A passport has only one side.',
  })

export const uploadCompanyDocumentSchema = z.object({
  documentType: z.enum(COMPANY_DOCUMENT_TYPES, { error: `Choose one of: ${COMPANY_DOCUMENT_TYPES.join(', ')}.` }),
})

export const reviewDocumentSchema = z
  .object({
    kind: z.enum(['user', 'company'], {
      message: 'Document kind must be "user" or "company".',
    }),
    documentId: z.coerce
      .number()
      .int('Invalid documentId.')
      .positive('Invalid documentId.'),
    action: z.enum(['approve', 'reject', 'resubmit'], {
      message: 'Action must be approve, reject, or resubmit.',
    }),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const needsNotes = data.action === 'reject' || data.action === 'resubmit'
    if (needsNotes && (!data.notes || data.notes.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message: 'Review notes are required when rejecting or requesting resubmission.',
      })
    }
  })

export const pendingDocumentsQuerySchema = z.object({
  status: z
    .enum(['Pending', 'Approved', 'Rejected', 'Resubmission Required'])
    .optional(),
})

export type UploadUserDocumentInput = z.infer<typeof uploadUserDocumentSchema>
export type UploadCompanyDocumentInput = z.infer<typeof uploadCompanyDocumentSchema>
export type ReviewDocumentInput = z.infer<typeof reviewDocumentSchema>
export type PendingDocumentsQuery = z.infer<typeof pendingDocumentsQuerySchema>