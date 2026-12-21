import jwt from "jsonwebtoken";
import type { JwtPayload, SystemRole } from "../types/auth.js";

/**
 * Read when used (not when this file loads), so tests and the server can set the
 * values first. JWT_SECRET / JWT_EXPIRES_IN are the names in .env.example;
 * JWT_ACCESS_SECRET / JWT_ACCESS_EXPIRES_IN still work for older .env files.
 */
function secret(): string {
  const value = process.env.JWT_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!value) {
    throw new Error("JWT_SECRET must be set in .env to sign and check login tokens.");
  }
  return value;
}

function expiresIn(): jwt.SignOptions["expiresIn"] {
  return (process.env.JWT_EXPIRES_IN ??
    process.env.JWT_ACCESS_EXPIRES_IN ??
    "1d") as jwt.SignOptions["expiresIn"];
}

export interface AccessTokenPayload {
  sub: string;
  role: SystemRole;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, secret(), {
    algorithm: "HS256",
    expiresIn: expiresIn(),
  });
}

/** Throws when the token is missing its signature, changed, or expired. */
export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, secret(), {
    algorithms: ["HS256"],
  }) as JwtPayload;
}

/** Milliseconds until the token expires, for the cookie's maxAge. */
export function msUntilExpiry(token: string): number {
  const decoded = jwt.decode(token) as JwtPayload | null;
  return decoded?.exp ? Math.max(0, decoded.exp * 1000 - Date.now()) : 0;
}
