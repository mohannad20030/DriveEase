import type { CookieOptions, Request, Response } from "express";
import { logActivity } from "../activityLogs/activityLogService.js";
import { HttpError } from "../errors/httpError.js";
import { validate } from "../middleware/validate.js";
import { msUntilExpiry } from "../utils/jwt.js";
import { getCurrentUser, loginUser, registerUser, requestPasswordReset, resetPasswordWithToken, } from "./authService.js";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema, } from "./authValidation.js";

export const ACCESS_TOKEN_COOKIE = "access_token";

const isOnline = process.env.NODE_ENV === "production";

// Online, the website and the API have different addresses, so the cookie needs "none" and HTTPS.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isOnline,
  sameSite: isOnline ? "none" : "lax",
  path: "/",
};

// Saves the login token in a cookie that JavaScript cannot read (httpOnly).
function setLoginCookie(res: Response, token: string) {
  res.cookie(ACCESS_TOKEN_COOKIE, token, {
    ...cookieOptions,
    maxAge: msUntilExpiry(token),
  });
}

// Checks the input, creates the account and logs the user in. Sends 201 (created).
export async function register(req: Request, res: Response) {
  const input = validate(registerSchema, req.body);
  const result = await registerUser(input);

  setLoginCookie(res, result.token);
  return res.status(201).json({ user: result.user });
}

// Checks the email and password, logs the user in and saves it in the activity logs.
export async function login(req: Request, res: Response) {
  const input = validate(loginSchema, req.body);
  const result = await loginUser(input);
  await logActivity(result.user.id, "LOGGED_IN", "users", result.user.id);

  setLoginCookie(res, result.token);
  return res.status(200).json({ user: result.user });
}

// Deletes the login cookie.
export function clearLoginCookie(res: Response) {
  res.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions);
}

// Logs the user out by deleting the login cookie.
export function logout(_req: Request, res: Response) {
  clearLoginCookie(res);
  return res.status(200).json({ message: "Logged out successfully." });
}

// Sends the details of the logged-in user.
export async function getMe(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const user = await getCurrentUser(req.user.id);
  return res.status(200).json(user);
}

// Sends an email with a link to reset the password.
export async function forgotPassword(req: Request, res: Response) {
  const input = validate(forgotPasswordSchema, req.body);
  const result = await requestPasswordReset(input);

  return res.status(200).json(result);
}

// Saves the new password, if the reset link is still valid.
export async function resetPassword(req: Request, res: Response) {
  const input = validate(resetPasswordSchema, req.body);
  const result = await resetPasswordWithToken(input);

  return res.status(200).json(result);
}
