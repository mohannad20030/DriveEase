import jwt from "jsonwebtoken";
import type { JwtPayload, SystemRole } from "../types/auth.js";

export interface AccessTokenPayload {
  sub: string;
  role: SystemRole;
}

// Gets the secret key that signs the login tokens from the .env file.
function getSecret(): string {
  const secret = process.env.JWT_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET must be set in .env to sign and check login tokens.");
  }
  return secret;
}

// Gets how long a login token works. If it is not in the .env file, it is 1 day.
function getExpiresIn(): jwt.SignOptions["expiresIn"] {
  const expiresIn = process.env.JWT_EXPIRES_IN ?? process.env.JWT_ACCESS_EXPIRES_IN ?? "1d";
  return expiresIn as jwt.SignOptions["expiresIn"];
}

// Creates the login token after a successful login.
export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, getSecret(), {
    algorithm: "HS256",
    expiresIn: getExpiresIn(),
  });
}

// Checks that the token is ours and not expired.
export function verifyAccessToken(token: string): JwtPayload {
  const payload = jwt.verify(token, getSecret(), { algorithms: ["HS256"] });
  return payload as JwtPayload;
}

// Returns how many milliseconds are left before the token expires.
export function msUntilExpiry(token: string): number {
  const payload = jwt.decode(token) as JwtPayload | null;
  if (!payload || !payload.exp) return 0;

  const expiresAtMs = payload.exp * 1000;
  return Math.max(0, expiresAtMs - Date.now());
}
