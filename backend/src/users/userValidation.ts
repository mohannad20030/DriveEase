import { z } from "zod";
import { email } from "../auth/authValidation.js";

function emptyTextToNull(value: unknown) {
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  return value;
}

export const updateMeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(150, "Full name can be at most 150 characters.")
    .optional(),
  phone: z.preprocess(
    emptyTextToNull,
    z.string().trim().max(30, "Phone can be at most 30 characters.").nullable().optional()
  ),
});

export type UpdateMeInput = z.output<typeof updateMeSchema>;

export const avatarParamsSchema = z.object({
  avatarId: z.uuid("Photo id is not valid."),
});

const currentPassword = z
  .string({ error: "Enter your current password." })
  .min(1, "Enter your current password.");

export const changeEmailSchema = z.object({
  newEmail: email,
  currentPassword: currentPassword,
});

export type ChangeEmailInput = z.output<typeof changeEmailSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: currentPassword,
    newPassword: z
      .string({ error: "Enter a new password." })
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password can be at most 128 characters."),
  })
  .refine((input) => input.newPassword !== input.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password that is different from your current one.",
  });

export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
