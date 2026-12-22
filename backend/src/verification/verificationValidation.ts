import { z } from 'zod'

export const uploadUserDocumentSchema = z.object({
  documentType: z.string().trim().min(1, 'Document type is required.').max(50),
  documentSide: z.enum(['Front', 'Back']).optional(),
  expiryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'expiryDate must be in YYYY-MM-DD format.')
    .optional(),
})

export type UploadUserDocumentInput = z.infer<typeof uploadUserDocumentSchema>