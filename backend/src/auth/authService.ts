import crypto from "node:crypto";
import { HttpError } from "../errors/httpError.js";
import { isUniqueViolation } from "../utils/databaseErrors.js";
import { signAccessToken } from "../utils/jwt.js";
import { sendPasswordResetEmail } from "../utils/mailer.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { BLOCKED_STATUSES, type PublicUser } from "../types/auth.js";
import { consumeResetTokenAndUpdatePassword, createCustomerWithProfile, createPasswordResetToken, findPublicUserById, } from "./authRepository.js";
import { findLoginCredentials, findPasswordResetTarget } from "./credentialsRepository.js";
import type { ForgotPasswordInput, LoginInput, RegisterInput, ResetPasswordInput, } from "./authValidation.js";

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const WRONG_LOGIN_MESSAGE = "Incorrect email or password.";
const RESET_LINK_SENT_MESSAGE = "If an account with that email exists, a password reset link has been sent.";
const DEFAULT_RESET_LINK_MINUTES = 60;

// Creates the login token with the id and role of the user.
function createLoginToken(user: PublicUser): string {
  return signAccessToken({ sub: String(user.id), role: user.role });
}

// Hashes the reset token, so the real one is never saved in the database.
function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

let dummyPasswordHash: Promise<string> | null = null;

// Makes a fake hash, used when the email does not exist.
function getDummyPasswordHash(): Promise<string> {
  if (dummyPasswordHash === null) {
    const randomPassword = crypto.randomBytes(16).toString("hex");
    dummyPasswordHash = hashPassword(randomPassword);
  }
  return dummyPasswordHash;
}

// Gets how many minutes a reset link works. The default is 60.
function getResetLinkMinutes(): number {
  const minutes = Number(process.env.RESET_TOKEN_TTL_MINUTES);
  if (Number.isInteger(minutes) && minutes > 0) return minutes;
  return DEFAULT_RESET_LINK_MINUTES;
}

// Gets the address of the website, without a slash at the end.
function getFrontendUrl(): string {
  let url = process.env.FRONTEND_URL ?? "http://localhost:5173";
  while (url.endsWith("/")) {
    url = url.slice(0, -1);
  }
  return url;
}

// Hashes the password and creates the account. Sends 409 if the email or registration number is already
// used.
export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const passwordHash = await hashPassword(input.password);

  let user: PublicUser;
  try {
    user = await createCustomerWithProfile({ ...input, passwordHash });
  } catch (error) {
    if (isUniqueViolation(error, "companies_registration_number_key")) {
      throw new HttpError(409, "A company with this registration number already exists.", {
        registrationNumber: "This registration number is already registered.",
      });
    }
    if (isUniqueViolation(error, "user_credentials_email_key")) {
      throw new HttpError(409, "An account with this email already exists.", {
        email: "This email is already registered.",
      });
    }
    throw error;
  }

  const token = createLoginToken(user);
  return { token, user };
}

// Checks the password. A wrong email and a wrong password get the same message, so nobody can find out
// which emails exist.
export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const credentials = await findLoginCredentials(input.email);

  let passwordIsCorrect: boolean;
  if (credentials) {
    passwordIsCorrect = await verifyPassword(credentials.passwordHash, input.password);
  } else {
    await verifyPassword(await getDummyPasswordHash(), input.password);
    passwordIsCorrect = false;
  }

  if (!credentials || !passwordIsCorrect) {
    throw new HttpError(401, WRONG_LOGIN_MESSAGE);
  }

  if (BLOCKED_STATUSES.includes(credentials.accountStatus)) {
    const status = credentials.accountStatus.toLowerCase();
    throw new HttpError(403, `This account is ${status}. Contact support.`);
  }

  const user = await findPublicUserById(credentials.id);
  if (!user) {
    throw new HttpError(401, WRONG_LOGIN_MESSAGE);
  }

  const token = createLoginToken(user);
  return { token, user };
}

// Gets the logged-in user, or sends 404 if they do not exist.
export async function getCurrentUser(userId: number): Promise<PublicUser> {
  const user = await findPublicUserById(userId);
  if (!user) {
    throw new HttpError(404, "User not found.");
  }
  return user;
}

// Creates a reset link and emails it. The answer is always the same, so nobody can find out which emails
// exist.
export async function requestPasswordReset(input: ForgotPasswordInput) {
  const user = await findPasswordResetTarget(input.email);

  if (!user || user.accountStatus === "Deactivated") {
    return { message: RESET_LINK_SENT_MESSAGE };
  }

  const minutes = getResetLinkMinutes();
  const rawToken = crypto.randomBytes(32).toString("hex");

  await createPasswordResetToken({
    userId: user.id,
    tokenHash: hashResetToken(rawToken),
    ttlMinutes: minutes,
  });

  const resetUrl = `${getFrontendUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl: resetUrl,
      expiresInMinutes: minutes,
    });
  } catch (error) {
    console.error("Failed to send password reset email:", error);
  }

  return { message: RESET_LINK_SENT_MESSAGE };
}

// Saves the new password, or sends 400 if the link is wrong or expired.
export async function resetPasswordWithToken(input: ResetPasswordInput) {
  const newPasswordHash = await hashPassword(input.newPassword);

  const userId = await consumeResetTokenAndUpdatePassword({
    tokenHash: hashResetToken(input.token),
    newPasswordHash: newPasswordHash,
  });

  if (userId === null) {
    throw new HttpError(400, "Reset token is invalid or has expired.");
  }

  return { message: "Password has been reset successfully." };
}
