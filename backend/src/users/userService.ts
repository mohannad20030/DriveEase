import { unlink } from "node:fs/promises";
import path from "node:path";
import { findPublicUserById } from "../auth/authRepository.js";
import { HttpError } from "../errors/httpError.js";
import { UPLOAD_DIR } from "../middleware/upload.js";
import type { PublicUser } from "../types/auth.js";
import { getUserProfileImageUrl, updateUserMe } from "./userRepository.js";
import type { UpdateMeInput } from "./userValidation.js";

const AVATAR_URL_START = "/uploads/avatars/";

async function deleteAvatarFile(imageUrl: string | null | undefined) {
  if (!imageUrl || !imageUrl.startsWith(AVATAR_URL_START)) return;

  const filename = path.basename(imageUrl);
  const filePath = path.join(UPLOAD_DIR, "avatars", filename);

  try {
    await unlink(filePath);
  } catch {
    return;
  }
}

export async function updateCurrentUserProfile(
  userId: number,
  input: UpdateMeInput,
  uploadedFilename?: string
): Promise<PublicUser> {
  let oldImageUrl: string | null = null;
  let newImageUrl: string | undefined = undefined;

  if (uploadedFilename) {
    oldImageUrl = await getUserProfileImageUrl(userId);
    newImageUrl = AVATAR_URL_START + uploadedFilename;
  }

  const userWasFound = await updateUserMe({
    userId: userId,
    fullName: input.fullName,
    phone: input.phone,
    profileImageUrl: newImageUrl,
  });

  if (!userWasFound) {
    await deleteAvatarFile(newImageUrl);
    throw new HttpError(404, "User not found.");
  }

  if (newImageUrl && oldImageUrl !== newImageUrl) {
    await deleteAvatarFile(oldImageUrl);
  }

  const user = await findPublicUserById(userId);
  if (!user) {
    throw new HttpError(404, "User not found.");
  }
  return user;
}
