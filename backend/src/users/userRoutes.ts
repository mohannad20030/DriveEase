import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";
import { changeEmail, changePassword, updateMe } from "./userController.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const limitPasswordAttempts = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

const router = Router();

router.patch("/me", authenticate, imageUpload("avatars"), updateMe);
router.put("/me", authenticate, imageUpload("avatars"), updateMe);
router.patch("/me/password", authenticate, limitPasswordAttempts, changePassword);
router.patch("/me/email", authenticate, limitPasswordAttempts, changeEmail);

export default router;
