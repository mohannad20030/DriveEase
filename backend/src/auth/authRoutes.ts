import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { loginSchema } from "./authValidation.js";
import { login, logout } from "./authController.js";

const router = Router();

router.post("/login", validate(loginSchema), login);
router.post("/logout", logout);

export default router;