import { z } from "zod";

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
