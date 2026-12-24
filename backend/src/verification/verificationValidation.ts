import { z } from 'zod'

export const uploadUserDocumentSchema = z
  .object({
    documentType: z.string().trim().min(1, 'Document type is required.').max(50),
    documentSide: z.enum(['Front', 'Back']).optional(),
    expiryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'expiryDate must be in YYYY-MM-DD format.')
      .optional(),
  })
  .refine((document) => document.documentType !== 'Driving License' || document.expiryDate !== undefined, {
    path: ['expiryDate'],
    error: 'Enter the expiry date of your driving license.',
  })

export const uploadCompanyDocumentSchema = z.object({
  documentType: z.string().trim().min(1, 'Document type is required.').max(100),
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