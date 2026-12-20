import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { avatarUpload } from "../middleware/upload.js";
import { updateMe } from "./userController.js";

const router = Router();

router.put("/me", authenticate, avatarUpload.single("avatar"), updateMe);

export default router;