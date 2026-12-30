import { z } from "zod";

// Changes an empty text to null.
function emptyTextToNull(value: unknown) {
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  return value;
}

// Rule for a text that can be empty, with a maximum length.
function optionalText(maxLength: number, tooLongMessage: string) {
  const text = z.string().trim().max(maxLength, tooLongMessage).nullable().optional();
  return z.preprocess(emptyTextToNull, text);
}

const LETTERS_AND_SPACES = /^[\p{L}\p{M} ]+$/u;

const SPACES_AND_DASHES = /[\s-]/g;
const PHONE_WITH_COUNTRY_CODE = /^\+[1-9]\d{6,14}$/;

export const optionalPhone = z.preprocess(
  emptyTextToNull,
  z
    .string()
    .transform((phone) => phone.replace(SPACES_AND_DASHES, ""))
    .pipe(z.string().regex(PHONE_WITH_COUNTRY_CODE, "Enter the phone with its country code, for example +96170123456."))
    .nullable()
    .optional()
);

export const fullName = z
  .string({ error: "Full name is required." })
  .trim()
  .min(2, "Full name must be at least 2 characters.")
  .max(150, "Full name can be at most 150 characters.")
  .regex(LETTERS_AND_SPACES, "Full name can only have letters and spaces.");

export const email = z
  .string({ error: "Email is required." })
  .trim()
  .toLowerCase()
  .max(255, "Email can be at most 255 characters.")
  .pipe(z.email("Enter a valid email address."));

const optionalEmail = z.preprocess(emptyTextToNull, email.nullable().optional());

const newPassword = z
  .string({ error: "Password is required." })
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password can be at most 128 characters.");

export const loginSchema = z.object({
  email: email,
  password: z.string({ error: "Password is required." }).min(1, "Password is required."),
});

export const registerSchema = z
  .object({
    fullName: fullName,
    email: email,
    password: newPassword,
    phone: optionalPhone,
    customerType: z.enum(["Individual", "Company"], { error: "Choose Individual or Company." }),
    companyName: optionalText(200, "Company name can be at most 200 characters."),
    registrationNumber: optionalText(100, "Registration number can be at most 100 characters."),
    address: optionalText(500, "Address can be at most 500 characters."),
    contactEmail: optionalEmail,
    contactPhone: optionalText(30, "Contact phone can be at most 30 characters."),
  })
  .superRefine((data, ctx) => {
    const isCompany = data.customerType === "Company";
    const hasCompanyName = data.companyName && data.companyName.length >= 2;

    if (isCompany && !hasCompanyName) {
      ctx.addIssue({
        code: "custom",
        path: ["companyName"],
        message: "Company name is required for company accounts.",
      });
    }
  });

export const forgotPasswordSchema = z.object({
  email: email,
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ error: "The reset link is missing its token." })
    .trim()
    .min(32, "This reset link is not valid."),
  newPassword: newPassword,
});

export type LoginInput = z.output<typeof loginSchema>;
export type RegisterInput = z.output<typeof registerSchema>;
export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;
