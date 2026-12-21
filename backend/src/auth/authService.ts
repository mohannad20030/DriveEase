import crypto from "node:crypto";
import { HttpError } from "../errors/httpError.js";
import { isUniqueViolation } from "../utils/databaseErrors.js";
import { signAccessToken } from "../utils/jwt.js";
import { sendPasswordResetEmail } from "../utils/mailer.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { BLOCKED_STATUSES, type PublicUser } from "../types/auth.js";
import {
  consumeResetTokenAndUpdatePassword,
  createCustomerWithProfile,
  createPasswordResetToken,
  findPublicUserById,
  findUserByEmail,
  findUserForPasswordReset,
} from "./authRepository.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "./authValidation.js";

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const WRONG_LOGIN = "Incorrect email or password.";
const RESET_SENT = "If an account with that email exists, a password reset link has been sent.";

const tokenFor = (user: PublicUser) => signAccessToken({ sub: String(user.id), role: user.role });

const hashResetToken = (rawToken: string) =>
  crypto.createHash("sha256").update(rawToken).digest("hex");

/**
 * Used when the email doesn't exist, so that answer takes as long as a wrong
 * password. Otherwise the timing would tell an attacker which emails have accounts.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(crypto.randomBytes(16).toString("hex")));

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  if (await findUserByEmail(input.email)) {
    throw new HttpError(409, "An account with this email already exists.", {
      email: "This email is already registered.",
    });
  }

  let userId: number;
  try {
    userId = await createCustomerWithProfile({
      ...input,
      passwordHash: await hashPassword(input.password),
    });
  } catch (error) {
    if (isUniqueViolation(error, "companies_registration_number_key")) {
      throw new HttpError(409, "A company with this registration number already exists.", {
        registrationNumber: "This registration number is already registered.",
      });
    }
    // Someone registered the same email at the same moment.
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "An account with this email already exists.", {
        email: "This email is already registered.",
      });
    }
    throw error;
  }

  const user = await findPublicUserById(userId);
  if (!user) throw new Error(`User ${userId} was not found right after being created.`);
  return { token: tokenFor(user), user };
}

export async function loginUser({ email, password }: LoginInput): Promise<AuthResult> {
  const row = await findUserByEmail(email);
  const passwordIsRight = await verifyPassword(row?.passwordHash ?? (await getDummyHash()), password);
  if (!row || !passwordIsRight) throw new HttpError(401, WRONG_LOGIN);

  // Only said after the right password, so it doesn't reveal anything to strangers.
  if (BLOCKED_STATUSES.includes(row.accountStatus)) {
    throw new HttpError(403, `This account is ${row.accountStatus.toLowerCase()}. Contact support.`);
  }

  const { passwordHash: _hash, ...user } = row;
  void _hash;
  return { token: tokenFor(user), user };
}

export async function getCurrentUser(userId: number): Promise<PublicUser> {
  const user = await findPublicUserById(userId);
  if (!user) throw new HttpError(404, "User not found.");
  return user;
}

export async function requestPasswordReset({ email }: ForgotPasswordInput) {
  const user = await findUserForPasswordReset(email);
  // The same answer whether or not the email exists, so nobody can test which emails have accounts.
  if (!user || user.accountStatus === "Deactivated") return { message: RESET_SENT };

  const configuredTtl = Number(process.env.RESET_TOKEN_TTL_MINUTES);
  const ttlMinutes = Number.isInteger(configuredTtl) && configuredTtl > 0 ? configuredTtl : 60;
  const rawToken = crypto.randomBytes(32).toString("hex");

  // Only the hash is stored, so a leaked database can't be used to reset passwords.
  await createPasswordResetToken({ userId: user.id, tokenHash: hashResetToken(rawToken), ttlMinutes });

  const frontendUrl = (process.env.FRONTEND_URL ?? "http://localhost:5173").replace(/\/+$/, "");
  try {
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl: `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`,
      expiresInMinutes: ttlMinutes,
    });
  } catch (error) {
    console.error("Failed to send password reset email:", error);
  }

  return { message: RESET_SENT };
}

export async function resetPasswordWithToken({ token, newPassword }: ResetPasswordInput) {
  const updatedUserId = await consumeResetTokenAndUpdatePassword({
    tokenHash: hashResetToken(token),
    newPasswordHash: await hashPassword(newPassword),
  });
  if (!updatedUserId) throw new HttpError(400, "Reset token is invalid or has expired.");

  return { message: "Password has been reset successfully." };
}
