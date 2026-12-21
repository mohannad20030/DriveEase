import { unlink } from "node:fs/promises";
import path from "node:path";
import { findPublicUserById } from "../auth/authRepository.js";
import { HttpError } from "../errors/httpError.js";
import { UPLOAD_DIR } from "../middleware/upload.js";
import type { PublicUser } from "../types/auth.js";
import { getUserProfileImageUrl, updateUserMe } from "./userRepository.js";
import type { UpdateMeInput } from "./userValidation.js";

const AVATAR_PREFIX = "/uploads/avatars/";

/** Deletes an old profile picture, but only one this server saved. */
async function removeAvatarFile(url: string | null) {
  if (!url?.startsWith(AVATAR_PREFIX)) return;
  const filename = path.basename(url);
  try {
    await unlink(path.join(UPLOAD_DIR, "avatars", filename));
  } catch {
    // Already gone: nothing to do.
  }
}

export async function updateCurrentUserProfile(
  userId: number,
  input: UpdateMeInput,
  uploadedFilename?: string
): Promise<PublicUser> {
  const previousImageUrl = uploadedFilename ? await getUserProfileImageUrl(userId) : null;
  const profileImageUrl = uploadedFilename ? `${AVATAR_PREFIX}${uploadedFilename}` : undefined;

  const updated = await updateUserMe({
    userId,
    fullName: input.fullName,
    phone: input.phone,
    profileImageUrl,
  });

  if (!updated) {
    await removeAvatarFile(profileImageUrl ?? null);
    throw new HttpError(404, "User not found.");
  }
  if (profileImageUrl && previousImageUrl !== profileImageUrl) {
    await removeAvatarFile(previousImageUrl);
  }

  const user = await findPublicUserById(userId);
  if (!user) throw new HttpError(404, "User not found.");
  return user;
}
