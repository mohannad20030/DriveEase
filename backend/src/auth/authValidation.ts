import { z } from "zod";

/** Optional text: trims it, and turns "" (an empty form field) into null. */
const optionalText = (max: number, message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(max, message).nullable().optional()
  );

const email = z
  .string({ error: "Email is required." })
  .trim()
  .toLowerCase()
  .max(255, "Email can be at most 255 characters.")
  .pipe(z.email("Enter a valid email address."));

/** At least 8 characters. The upper limit stops very long inputs slowing argon2 down. */
const newPassword = z
  .string({ error: "Password is required." })
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password can be at most 128 characters.");

export const loginSchema = z.object({
  email,
  password: z.string({ error: "Password is required." }).min(1, "Password is required."),
});

export const registerSchema = z
  .object({
    fullName: z
      .string({ error: "Full name is required." })
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(150, "Full name can be at most 150 characters."),
    email,
    password: newPassword,
    phone: optionalText(30, "Phone can be at most 30 characters."),
    customerType: z.enum(["Individual", "Company"], {
      error: "Choose Individual or Company.",
    }),
    companyName: optionalText(200, "Company name can be at most 200 characters."),
    registrationNumber: optionalText(100, "Registration number can be at most 100 characters."),
    address: optionalText(500, "Address can be at most 500 characters."),
    contactEmail: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? null : value),
      email.nullable().optional()
    ),
    contactPhone: optionalText(30, "Contact phone can be at most 30 characters."),
  })
  .superRefine((data, ctx) => {
    if (data.customerType === "Company" && (!data.companyName || data.companyName.length < 2)) {
      ctx.addIssue({
        code: "custom",
        path: ["companyName"],
        message: "Company name is required for company accounts.",
      });
    }
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z
    .string({ error: "The reset link is missing its token." })
    .trim()
    .min(32, "This reset link is not valid."),
  newPassword,
});

export type LoginInput = z.output<typeof loginSchema>;
export type RegisterInput = z.output<typeof registerSchema>;
export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;
