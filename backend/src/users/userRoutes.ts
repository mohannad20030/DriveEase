import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";
import { updateMe } from "./userController.js";

const router = Router();

// Accepts JSON, or a form with an optional photo in the "image" field.
// PATCH is what the website sends; PUT is kept for anyone already using it.
router.patch("/me", authenticate, imageUpload("avatars"), updateMe);
router.put("/me", authenticate, imageUpload("avatars"), updateMe);

export default router;
