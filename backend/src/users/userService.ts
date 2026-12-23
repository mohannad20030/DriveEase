import { findPublicUserById } from "../auth/authRepository.js";
import { changeEmail, changePasswordHash, findPasswordHashByUserId } from "../auth/credentialsRepository.js";
import { HttpError } from "../errors/httpError.js";
import type { PublicUser } from "../types/auth.js";
import { isUniqueViolation } from "../utils/databaseErrors.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { findAvatarById, saveAvatar, updateUserMe, type Avatar } from "./userRepository.js";
import type { ChangeEmailInput, ChangePasswordInput, UpdateMeInput } from "./userValidation.js";

export async function updateCurrentUserProfile(
  userId: number,
  input: UpdateMeInput,
  newAvatar?: Avatar
): Promise<PublicUser> {
  const userWasFound = await updateUserMe({
    userId: userId,
    fullName: input.fullName,
    phone: input.phone,
  });

  if (!userWasFound) {
    throw new HttpError(404, "User not found.");
  }

  if (newAvatar) {
    await saveAvatar(userId, newAvatar);
  }

  const user = await findPublicUserById(userId);
  if (!user) {
    throw new HttpError(404, "User not found.");
  }
  return user;
}

export async function getAvatar(avatarId: string): Promise<Avatar> {
  const avatar = await findAvatarById(avatarId);
  if (!avatar) {
    throw new HttpError(404, "Photo not found.");
  }
  return avatar;
}

const WRONG_CURRENT_PASSWORD_MESSAGE = "Your current password is incorrect.";

async function checkCurrentPassword(userId: number, currentPassword: string): Promise<void> {
  const savedPasswordHash = await findPasswordHashByUserId(userId);
  if (!savedPasswordHash) {
    throw new HttpError(404, "User not found.");
  }

  const currentPasswordIsCorrect = await verifyPassword(savedPasswordHash, currentPassword);
  if (!currentPasswordIsCorrect) {
    throw new HttpError(400, WRONG_CURRENT_PASSWORD_MESSAGE, {
      currentPassword: WRONG_CURRENT_PASSWORD_MESSAGE,
    });
  }
}

export async function changeMyPassword(userId: number, input: ChangePasswordInput): Promise<void> {
  await checkCurrentPassword(userId, input.currentPassword);

  const newPasswordHash = await hashPassword(input.newPassword);
  await changePasswordHash(userId, newPasswordHash);
}

export async function changeMyEmail(userId: number, input: ChangeEmailInput): Promise<void> {
  await checkCurrentPassword(userId, input.currentPassword);

  const user = await findPublicUserById(userId);
  if (user && user.email === input.newEmail) {
    throw new HttpError(400, "This is already your email.", {
      newEmail: "This is already your email.",
    });
  }

  try {
    await changeEmail(userId, input.newEmail);
  } catch (error) {
    if (isUniqueViolation(error, "user_credentials_email_key")) {
      throw new HttpError(409, "This email is already used by another account.", {
        newEmail: "This email is already used by another account.",
      });
    }
    throw error;
  }
}
