import fs from "node:fs/promises";
import path from "node:path";
import { getUserProfileImageUrl, updateUserMe } from "./userRepository.js";
import type { UpdateMeInput } from "./userValidation.js";

function toPublicUploadPath(filePath: string): string {
  const rel = path.relative(process.cwd(), filePath).replaceAll("\\", "/");
  return rel.startsWith("/") ? rel : `/${rel}`;
}

async function removeLocalAvatarIfManaged(urlOrPath: string | null) {
  if (!urlOrPath || !urlOrPath.startsWith("/uploads/avatars/")) return;
  const fullPath = path.resolve(process.cwd(), urlOrPath.slice(1));
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing or already-removed files
  }
}

export async function updateCurrentUserProfile(
  userId: number,
  input: UpdateMeInput,
  uploadedFile?: Express.Multer.File
) {
  const previousImageUrl = uploadedFile
    ? await getUserProfileImageUrl(userId)
    : null;

  const profileImageUrl = uploadedFile
    ? toPublicUploadPath(uploadedFile.path)
    : undefined;

  const updated = await updateUserMe({
    userId,
    fullName: input.fullName,
    phone: input.phone,
    profileImageUrl,
  });

  if (!updated) {
    if (uploadedFile) await removeLocalAvatarIfManaged(profileImageUrl ?? null);
    const err = new Error("User not found") as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (uploadedFile && previousImageUrl && previousImageUrl !== profileImageUrl) {
    await removeLocalAvatarIfManaged(previousImageUrl);
  }

  return updated;
}