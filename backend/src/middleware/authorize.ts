import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/httpError.js";
import type { SystemRole } from "../types/auth.js";

/**
 * Use after authenticate: lets the request through only for the given roles.
 * Example: router.post("/", authenticate, authorize("Admin"), createCar)
 */
export function authorize(...allowedRoles: SystemRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new HttpError(401, "Please log in to continue.");
    if (!allowedRoles.includes(req.user.role)) {
      throw new HttpError(403, "You don't have permission to do this.");
    }
    next();
  };
}

/** Use after authenticate: only customers whose account is Active. */
export function requireActiveCustomer(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, "Please log in to continue.");
  if (req.user.role !== "Customer") throw new HttpError(403, "Only customers can do this.");
  if (req.user.accountStatus !== "Active") {
    throw new HttpError(403, "Your account must be active to do this.");
  }
  next();
}
