import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/httpError.js";
import type { SystemRole } from "../types/auth.js";

export function isAdminUser(req: Request): boolean {
  return req.user !== undefined && req.user.role === "Admin";
}

export function authorize(...allowedRoles: SystemRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new HttpError(401, "Please log in to continue.");
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new HttpError(403, "You don't have permission to do this.");
    }

    next();
  };
}

export function requireActiveCustomer(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    throw new HttpError(401, "Please log in to continue.");
  }

  if (req.user.role !== "Customer") {
    throw new HttpError(403, "Only customers can do this.");
  }

  if (req.user.accountStatus !== "Active") {
    throw new HttpError(403, "Your account must be active to do this.");
  }

  next();
}
