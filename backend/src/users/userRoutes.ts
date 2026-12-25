import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.js";
import { avatarUpload } from "../middleware/upload.js";
import { changeEmail, changePassword, deleteAccount, sendAvatar, updateMe } from "./userController.js";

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

router.get("/avatars/:avatarId", sendAvatar);
router.patch("/me", authenticate, avatarUpload, updateMe);
router.put("/me", authenticate, avatarUpload, updateMe);
router.patch("/me/password", authenticate, limitPasswordAttempts, changePassword);
router.patch("/me/email", authenticate, limitPasswordAttempts, changeEmail);
router.delete("/me", authenticate, limitPasswordAttempts, deleteAccount);

export default router;
