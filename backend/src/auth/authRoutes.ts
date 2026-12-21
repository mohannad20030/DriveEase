import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.js";
import { forgotPassword, login, logout, me, register, resetPassword } from "./authController.js";

/**
 * Limits how often one address can try these, to slow down password guessing
 * and email spam. Turned off in automated tests, which call them many times.
 */
const limit = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    message: { error: "Too many attempts. Please wait a few minutes and try again." },
  });

const router = Router();

router.post("/register", limit(10), register);
router.post("/login", limit(10), login);
router.post("/logout", logout);
router.get("/me", authenticate, me);
router.post("/forgot-password", limit(5), forgotPassword);
router.post("/reset-password", limit(10), resetPassword);

export default router;
