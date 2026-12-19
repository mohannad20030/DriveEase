import { Request, Response, NextFunction, CookieOptions } from "express";
import { loginUser } from "./authService.js";

const isProd = process.env.NODE_ENV === "production";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax",
  path: "/",
};

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { accessToken, user } = await loginUser(req.body);

    res.cookie("access_token", accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60 * 1000, // 15 minutes
    });

    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

export function logout(_req: Request, res: Response) {
  res.clearCookie("access_token", cookieOptions);
  return res.status(200).json({ message: "Logged out successfully" });
}