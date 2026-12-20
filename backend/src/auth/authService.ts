import crypto from "crypto";
import nodemailer from "nodemailer";
import {
  consumeResetTokenAndUpdatePassword,
  createCustomerWithProfile,
  createPasswordResetToken,
  findUserByEmail,
  findUserForPasswordReset,
} from "./authRepository.js";
import {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "./authValidation.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { signAccessToken } from "../utils/jwt.js";

function getPgCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    return String((err as { code?: unknown }).code);
  }
  return undefined;
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function createMailerTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
  });
}

async function sendPasswordResetEmail(params: {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<void> {
  const transporter = createMailerTransport();

  await transporter.sendMail({
    from: process.env.MAIL_FROM || "no-reply@example.com",
    to: params.to,
    subject: "Reset your password",
    text: [
      `Hi ${params.fullName},`,
      "",
      "We received a request to reset your password.",
      `Open this link to set a new password (expires in ${params.expiresInMinutes} minutes):`,
      params.resetUrl,
      "",
      "If you did not request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <p>Hi ${escapeHtml(params.fullName)},</p>
      <p>We received a request to reset your password.</p>
      <p><a href="${escapeHtml(params.resetUrl)}">Reset Password</a></p>
      <p>This link expires in ${params.expiresInMinutes} minutes. If you didn't request this, ignore this email.</p>
    `,
  });
}

export async function registerUser(input: RegisterInput) {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    const err = new Error("Email is already registered") as Error & {
      status?: number;
    };
    err.status = 409;
    throw err;
  }

  const passwordHash = await hashPassword(input.password);

  let user;
  try {
    user = await createCustomerWithProfile({
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      phone: input.phone,
      customerType: input.customerType,
      companyName: input.companyName,
      registrationNumber: input.registrationNumber,
      address: input.address,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
    });
  } catch (err) {
    if (getPgCode(err) === "23505") {
      const conflict = new Error(
        "Email or registration number already exists"
      ) as Error & { status?: number };
      conflict.status = 409;
      throw conflict;
    }
    throw err;
  }

  const accessToken = signAccessToken({
    sub: String(user.id),
    role: user.role,
  });

  return { accessToken, user };
}

export async function loginUser({ email, password }: LoginInput) {
  const user = await findUserByEmail(email);

  if (!user || user.accountStatus.toLowerCase() !== "active") {
    const err = new Error("Invalid email or password") as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }

  const isValid = await verifyPassword(user.passwordHash, password);
  if (!isValid) {
    const err = new Error("Invalid email or password") as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }

  const accessToken = signAccessToken({
    sub: String(user.id),
    role: user.role,
  });

  return {
    accessToken,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      profileImageUrl: user.profileImageUrl,
      customerType: user.customerType,
      companyId: user.companyId,
    },
  };
}

export async function requestPasswordReset({ email }: ForgotPasswordInput) {
  const genericMessage =
    "If an account with that email exists, a password reset link has been sent.";

  const user = await findUserForPasswordReset(email);
  if (!user || user.accountStatus.toLowerCase() === "deactivated") {
    return { message: genericMessage };
  }

  const ttlMinutes = Number(process.env.RESET_TOKEN_TTL_MINUTES || 60);
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(rawToken);

  await createPasswordResetToken({
    userId: user.id,
    tokenHash,
    ttlMinutes,
  });

  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(
    /\/+$/,
    ""
  );
  const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      resetUrl,
      expiresInMinutes: ttlMinutes,
    });
  } catch (err) {
    console.error("Failed to send password reset email:", err);
  }

  return { message: genericMessage };
}

export async function resetPasswordWithToken({
  token,
  newPassword,
}: ResetPasswordInput) {
  const tokenHash = hashResetToken(token);
  const newPasswordHash = await hashPassword(newPassword);

  const updatedUserId = await consumeResetTokenAndUpdatePassword({
    tokenHash,
    newPasswordHash,
  });

  if (!updatedUserId) {
    const err = new Error("Reset token is invalid or has expired") as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  return { message: "Password has been reset successfully." };
}