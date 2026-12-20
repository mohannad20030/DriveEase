import { z } from "zod";

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Valid email is required"),
    password: z.string().min(1, "Password is required"),
  }),
});

export const registerSchema = z.object({
  body: z
    .object({
      fullName: z.string().trim().min(2, "Full name is required").max(150),
      email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
      password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128),
      phone: z.string().trim().max(30).optional().nullable(),
      customerType: z.enum(["INDIVIDUAL", "COMPANY"]),
      companyName: z.string().trim().min(2).max(200).optional(),
      registrationNumber: z.string().trim().max(100).optional().nullable(),
      address: z.string().trim().optional().nullable(),
      contactEmail: z.string().trim().toLowerCase().email().max(255).optional().nullable(),
      contactPhone: z.string().trim().max(30).optional().nullable(),
    })
    .superRefine((data, ctx) => {
      if (data.customerType === "COMPANY" && !data.companyName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["companyName"],
          message: "Company name is required for COMPANY accounts",
        });
      }
    }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().trim().min(32, "Valid reset token is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128),
  }),
});

export type LoginInput = z.infer<typeof loginSchema>["body"];
export type RegisterInput = z.infer<typeof registerSchema>["body"];
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>["body"];
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>["body"];