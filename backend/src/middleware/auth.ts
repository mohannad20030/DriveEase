import type { NextFunction, Request, Response } from "express";
import { findAuthUserById } from "../auth/authRepository.js";
import { HttpError } from "../errors/httpError.js";
import { BLOCKED_STATUSES } from "../types/auth.js";
import { verifyAccessToken } from "../utils/jwt.js";

function getCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1 || part.slice(0, idx).trim() !== name) continue;
    const rawValue = part.slice(idx + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
}

/** The token from "Authorization: Bearer <token>", or else from the access_token cookie. */
function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;
  return getCookieValue(req.headers.cookie, "access_token");
}

/**
 * Lets the request through only with a valid, unexpired token of an account
 * that still exists and isn't suspended or deactivated. Puts the user on req.user.
 * The role is read from the database, not the token, so a role change applies at once.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) throw new HttpError(401, "Please log in to continue.");

  let userId: number;
  try {
    userId = Number(verifyAccessToken(token).sub);
  } catch {
    throw new HttpError(401, "Your session has expired. Please log in again.");
  }
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new HttpError(401, "Your session has expired. Please log in again.");
  }

  const user = await findAuthUserById(userId);
  if (!user || BLOCKED_STATUSES.includes(user.accountStatus)) {
    throw new HttpError(401, "This account can no longer be used. Contact support.");
  }

  req.user = user;
  next();
}
