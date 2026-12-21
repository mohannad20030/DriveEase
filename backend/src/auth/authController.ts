import type { CookieOptions, Request, Response } from "express";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { msUntilExpiry } from "../utils/jwt.js";
import {
  getCurrentUser,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
} from "./authService.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./authValidation.js";

export const ACCESS_TOKEN_COOKIE = "access_token";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

/**
 * The token is sent two ways: in the JSON (the website keeps it and sends it as
 * "Authorization: Bearer ...") and as an httpOnly cookie, which lives exactly as long as the token.
 */
function setTokenCookie(res: Response, token: string) {
  res.cookie(ACCESS_TOKEN_COOKIE, token, { ...cookieOptions, maxAge: msUntilExpiry(token) });
}

export async function register(req: Request, res: Response) {
  const result = await registerUser(validate(registerSchema, req.body));
  setTokenCookie(res, result.token);
  return res.status(201).json(result);
}

export async function login(req: Request, res: Response) {
  const result = await loginUser(validate(loginSchema, req.body));
  setTokenCookie(res, result.token);
  return res.status(200).json(result);
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions);
  return res.status(200).json({ message: "Logged out successfully." });
}

/** The logged-in user, so the website can stay logged in after a page refresh. */
export async function me(req: Request, res: Response) {
  if (!req.user) throw new HttpError(401, "Please log in to continue.");
  return res.status(200).json(await getCurrentUser(req.user.id));
}

export async function forgotPassword(req: Request, res: Response) {
  return res.status(200).json(await requestPasswordReset(validate(forgotPasswordSchema, req.body)));
}

export async function resetPassword(req: Request, res: Response) {
  return res.status(200).json(await resetPasswordWithToken(validate(resetPasswordSchema, req.body)));
}
