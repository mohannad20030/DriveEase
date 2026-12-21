import { z } from "zod";

export const updateMeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(150, "Full name can be at most 150 characters.")
    .optional(),
  // "" or null removes the phone number.
  phone: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(30, "Phone can be at most 30 characters.").nullable().optional()
  ),
});

export type UpdateMeInput = z.output<typeof updateMeSchema>;
