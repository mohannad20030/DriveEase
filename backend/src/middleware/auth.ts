import { Request, Response, NextFunction } from "express";
import { pool } from "../db/database.js"; // match your export in src/db
import { verifyAccessToken } from "../utils/jwt.js";
import { AuthUser } from "../types/auth.js";

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return req.cookies?.access_token ?? null;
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