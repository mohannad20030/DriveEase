import { z } from 'zod'

const optionalTrimmedString = (max: number) =>
  z.string().trim().max(max).optional().nullable()

export const createCompanySchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required.').max(200),
  registrationNumber: z.string().trim().min(1).max(100).optional().nullable(),
  address: optionalTrimmedString(2000),
  contactEmail: z
    .string()
    .trim()
    .email('Invalid contact email.')
    .max(255)
    .optional()
    .nullable(),
  contactPhone: optionalTrimmedString(30),
})

export const updateCompanySchema = z
  .object({
    companyName: z.string().trim().min(1).max(200).optional(),
    registrationNumber: z.string().trim().min(1).max(100).optional().nullable(),
    address: optionalTrimmedString(2000),
    contactEmail: z
      .string()
      .trim()
      .email('Invalid contact email.')
      .max(255)
      .optional()
      .nullable(),
    contactPhone: optionalTrimmedString(30),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  })

export type CreateCompanyInput = z.infer<typeof createCompanySchema>
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>