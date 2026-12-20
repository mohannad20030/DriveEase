import { z } from "zod";

export const updateMeSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;