import { Request, Response, NextFunction } from "express";
import { updateCurrentUserProfile } from "./userService.js";
import { updateMeSchema } from "./userValidation.js";

export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const parsed = updateMeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const user = await updateCurrentUserProfile(
      req.user.id,
      parsed.data,
      req.file
    );

    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}