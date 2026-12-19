import { Request, Response, NextFunction } from "express";
import { SystemRole } from "../types/auth.js";

export function authorize(...allowedRoles: SystemRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    return next();
  };
}

export function requireVerifiedCustomer(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required" });
  }
  if (req.user.role !== "CUSTOMER") {
    return res.status(403).json({ message: "Customer role required" });
  }
  if (req.user.verificationStatus !== "APPROVED") {
    return res.status(403).json({
      message: "Account verification must be approved before booking",
      verificationStatus: req.user.verificationStatus,
    });
  }
  return next();
}