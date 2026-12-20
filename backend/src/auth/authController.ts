import { Request, Response, NextFunction, CookieOptions } from "express";
import {
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
} from "./authService.js";

const isProd = process.env.NODE_ENV === "production";
const ACCESS_TOKEN_COOKIE = "access_token";
const ACCESS_TOKEN_MAX_AGE = 15 * 60 * 1000; // 15 minutes

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
};

function setAccessTokenCookie(res: Response, accessToken: string) {
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...cookieOptions,
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { accessToken, user } = await registerUser(req.body);
    setAccessTokenCookie(res, accessToken);
    return res.status(201).json({ user });
  } catch (err) {
    return next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { accessToken, user } = await loginUser(req.body);
    setAccessTokenCookie(res, accessToken);
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(ACCESS_TOKEN_COOKIE, cookieOptions);
  return res.status(200).json({ message: "Logged out successfully" });
}

export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = await requestPasswordReset(req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const result = await resetPasswordWithToken(req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}