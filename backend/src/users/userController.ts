import type { Request, Response } from "express";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { updateCurrentUserProfile } from "./userService.js";
import { updateMeSchema } from "./userValidation.js";

/** Updates the logged-in user's name, phone and, if one was sent, profile picture. */
export async function updateMe(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, "Please log in to continue.");
  const input = validate(updateMeSchema, req.body ?? {});
  const user = await updateCurrentUserProfile(req.user.id, input, req.file?.filename);
  return res.status(200).json(user);
}
