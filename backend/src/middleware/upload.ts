import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export function createUploadMiddleware(subDir: string, maxBytes = 2 * 1024 * 1024) {
  const destDir = path.resolve(process.cwd(), "uploads", subDir);
  fs.mkdirSync(destDir, { recursive: true });

  const storage = multer.diskStorage({
    destination(_req, _file, cb) {
      cb(null, destDir);
    },
    filename(_req, file, cb) {
      const ext = ALLOWED_MIME[file.mimetype] ?? path.extname(file.originalname).toLowerCase();
      const safeName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
      cb(null, safeName);
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxBytes },
    fileFilter(_req, file, cb) {
      if (!ALLOWED_MIME[file.mimetype]) {
        cb(new Error("Only JPEG, PNG, and WebP images are allowed"));
        return;
      }
      cb(null, true);
    },
  });
}

export const avatarUpload = createUploadMiddleware("avatars", 2 * 1024 * 1024);