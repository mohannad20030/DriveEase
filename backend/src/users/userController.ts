import type { Request, Response } from "express";
import { clearLoginCookie } from "../auth/authController.js";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { changeMyEmail, changeMyPassword, deleteMyAccount, getAvatar, updateCurrentUserProfile } from "./userService.js";
import { avatarParamsSchema, changeEmailSchema, changePasswordSchema, deleteAccountSchema, updateMeSchema } from "./userValidation.js";

// Updates the name, the phone or the photo of the logged-in user.
export async function updateMe(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(updateMeSchema, req.body ?? {});
  const newAvatar = req.file ? { image: req.file.buffer, mimeType: req.file.mimetype } : undefined;

  const user = await updateCurrentUserProfile(req.user.id, input, newAvatar);
  return res.status(200).json(user);
}

// Sends a profile photo to the browser, which can keep it so it loads faster next time.
export async function sendAvatar(req: Request, res: Response) {
  const { avatarId } = validate(avatarParamsSchema, req.params);
  const avatar = await getAvatar(avatarId);

  res.setHeader("Content-Type", avatar.mimeType);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  return res.send(avatar.image);
}

// Changes the password, then logs the user out so they log in again.
export async function changePassword(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(changePasswordSchema, req.body);
  await changeMyPassword(req.user.id, input);

  clearLoginCookie(res);
  return res.status(200).json({ message: "Password changed. Please log in again." });
}

// Changes the email, then logs the user out so they log in again.
export async function changeEmail(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const input = validate(changeEmailSchema, req.body);
  await changeMyEmail(req.user.id, input);

  clearLoginCookie(res);
  return res.status(200).json({ message: "Email changed. Please log in again." });
}

// Deletes the account of the logged-in customer. Sends 204 (done, nothing to send back).
export async function deleteAccount(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const { currentPassword } = validate(deleteAccountSchema, req.body ?? {});
  await deleteMyAccount(req.user, currentPassword);

  clearLoginCookie(res);
  return res.status(204).end();
}
