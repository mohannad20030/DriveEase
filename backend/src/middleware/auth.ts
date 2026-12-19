import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../db/database.js"; 
import { AuthUser, JwtPayload } from "../types/auth.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET!;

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

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, ACCESS_SECRET, {
      algorithms: ["HS256"],
    }) as JwtPayload;
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  try {
    const { rows } = await pool.query<AuthUser>(
      `SELECT
         id,
         role,
         customer_type AS "customerType",
         verification_status AS "verificationStatus",
         is_active AS "isActive"
       FROM users
       WHERE id = $1`,
      [decoded.sub]
    );

    const user = rows[0];
    if (!user || !user.isActive) {
      return res.status(401).json({ message: "Account inactive or not found" });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}