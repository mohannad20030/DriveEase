import type { Request, Response } from "express";
import { clearLoginCookie } from "../auth/authController.js";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { changeMyEmail, changeMyPassword, updateCurrentUserProfile } from "./userService.js";
import { changeEmailSchema, changePasswordSchema, updateMeSchema } from "./userValidation.js";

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

  clearLoginCookie(res);
  return res.status(200).json({ message: "Password changed. Please log in again." });
}

export async function changeEmail(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(changeEmailSchema, req.body);
  await changeMyEmail(req.user.id, input);

  clearLoginCookie(res);
  return res.status(200).json({ message: "Email changed. Please log in again." });
}
