import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.js";
import { forgotPassword, login, logout, me, register, resetPassword } from "./authController.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function limitAttempts(maxAttempts: number) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: maxAttempts,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    message: { error: "Too many attempts. Please wait a few minutes and try again." },
  });
}

const router = Router();

router.post("/register", limitAttempts(10), register);
router.post("/login", limitAttempts(10), login);
router.post("/logout", logout);
router.get("/me", authenticate, me);
router.post("/forgot-password", limitAttempts(5), forgotPassword);
router.post("/reset-password", limitAttempts(10), resetPassword);

export default router;
