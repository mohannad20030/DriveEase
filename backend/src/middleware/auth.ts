import { Request, Response, NextFunction } from "express";
import { pool } from "../db/database.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { AuthUser } from "../types/auth.js";

function getCookieValue(
  cookieHeader: string | undefined,
  name: string
): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const rawValue = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return getCookieValue(req.headers.cookie, "access_token");
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  const userId = Number(decoded.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(401).json({ message: "Invalid token subject" });
  }

  try {
    const { rows } = await pool.query<AuthUser>(
      `SELECT
         u.id,
         u.role,
         u.account_status AS "accountStatus",
         cp.customer_type AS "customerType",
         c.id AS "companyId"
       FROM users u
       LEFT JOIN customer_profiles cp ON cp.user_id = u.id
       LEFT JOIN companies c ON c.customer_profile_id = cp.id
       WHERE u.id = $1
       LIMIT 1`,
      [userId]
    );

    const user = rows[0];
    if (!user || user.accountStatus.toLowerCase() !== "active") {
      return res.status(401).json({ message: "Account inactive or not found" });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}