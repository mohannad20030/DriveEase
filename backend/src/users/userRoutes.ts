import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";
import { updateMe } from "./userController.js";

const router = Router();

router.patch("/me", authenticate, imageUpload("avatars"), updateMe);
router.put("/me", authenticate, imageUpload("avatars"), updateMe);

export default router;
