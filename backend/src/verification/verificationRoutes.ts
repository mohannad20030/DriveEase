import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { documentUpload } from "../middleware/upload.js";
import {handleGetMyDocuments, handleUploadDocument,} from "./verificationController.js";

const router = Router();

router.use(authenticate);

router.post("/", documentUpload("file"), handleUploadDocument);
router.get("/me", handleGetMyDocuments);

export default router;