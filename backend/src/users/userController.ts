import type { Request, Response } from "express";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { changeMyPassword, updateCurrentUserProfile } from "./userService.js";
import { changePasswordSchema, updateMeSchema } from "./userValidation.js";

export async function updateMe(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(updateMeSchema, req.body ?? {});
  const uploadedFilename = req.file ? req.file.filename : undefined;

  const user = await updateCurrentUserProfile(req.user.id, input, uploadedFilename);
  return res.status(200).json(user);
}

export async function changePassword(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(changePasswordSchema, req.body);
  await changeMyPassword(req.user.id, input);
  return res.status(200).json({ message: "Password changed." });
}
