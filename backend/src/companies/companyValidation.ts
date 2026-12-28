import { z } from 'zod'

// Rule for a text that can be empty. An empty text becomes null.
const optionalTrimmedString = (max: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(max).optional().nullable(),
  )

const optionalEmail = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().email('Invalid contact email.').max(255).optional().nullable(),
)

const optionalRegistrationNumber = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().min(1).max(100).optional().nullable(),
)

export const createCompanySchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required.').max(200),
  registrationNumber: optionalRegistrationNumber,
  address: optionalTrimmedString(2000),
  contactEmail: optionalEmail,
  contactPhone: optionalTrimmedString(30),
})

export const updateCompanySchema = z
  .object({
    companyName: z.string().trim().min(1).max(200).optional(),
    registrationNumber: optionalRegistrationNumber,
    address: optionalTrimmedString(2000),
    contactEmail: optionalEmail,
    contactPhone: optionalTrimmedString(30),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided.',
  })

export type CreateCompanyInput = z.infer<typeof createCompanySchema>
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>