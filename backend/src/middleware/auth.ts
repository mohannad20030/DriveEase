import type { NextFunction, Request, Response } from "express";
import { findAuthUserById } from "../auth/authRepository.js";
import { HttpError } from "../errors/httpError.js";
import { BLOCKED_STATUSES } from "../types/auth.js";
import { verifyAccessToken } from "../utils/jwt.js";

const SESSION_EXPIRED_MESSAGE = "Your session has expired. Please log in again.";

function getCookie(req: Request, cookieName: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");
  for (const cookie of cookies) {
    const equalSign = cookie.indexOf("=");
    if (equalSign === -1) continue;

    const name = cookie.slice(0, equalSign).trim();
    if (name !== cookieName) continue;

    const value = cookie.slice(equalSign + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

function getLoginToken(req: Request): string | null {
  const authorizationHeader = req.headers.authorization;

  if (authorizationHeader && authorizationHeader.startsWith("Bearer ")) {
    const token = authorizationHeader.slice("Bearer ".length).trim();
    if (token === "") return null;
    return token;
  }

  return getCookie(req, "access_token");
}

function getUserIdFromToken(token: string): number {
  let userId: number;
  try {
    const payload = verifyAccessToken(token);
    userId = Number(payload.sub);
  } catch {
    throw new HttpError(401, SESSION_EXPIRED_MESSAGE);
  }

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new HttpError(401, SESSION_EXPIRED_MESSAGE);
  }
  return userId;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = getLoginToken(req);
  if (!token) {
    throw new HttpError(401, "Please log in to continue.");
  }

  const userId = getUserIdFromToken(token);
  const user = await findAuthUserById(userId);

  if (!user || BLOCKED_STATUSES.includes(user.accountStatus)) {
    throw new HttpError(401, "This account can no longer be used. Contact support.");
  }

  req.user = user;
  next();
}

export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  const token = getLoginToken(req);
  if (!token) {
    next();
    return;
  }

  let userId: number;
  try {
    userId = getUserIdFromToken(token);
  } catch {
    next();
    return;
  }

  const user = await findAuthUserById(userId);
  if (user && !BLOCKED_STATUSES.includes(user.accountStatus)) {
    req.user = user;
  }
  next();
}
