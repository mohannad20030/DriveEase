import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { findUserByEmail } from "./authRepository.js";
import { LoginInput } from "./authValidation.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET!;
const ACCESS_EXPIRES_IN = (process.env.JWT_ACCESS_EXPIRES_IN ||
  "15m") as jwt.SignOptions["expiresIn"];

export async function loginUser({ email, password }: LoginInput) {
  const user = await findUserByEmail(email);

  // Check your exact seeded account_status value (e.g. "Active" vs "ACTIVE")
  if (!user || user.accountStatus.toLowerCase() !== "active") {
    const err = new Error("Invalid email or password") as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }

  const isValid = await argon2.verify(user.passwordHash, password);
  if (!isValid) {
    const err = new Error("Invalid email or password") as Error & {
      status?: number;
    };
    err.status = 401;
    throw err;
  }

  const accessToken = jwt.sign(
    { sub: String(user.id), role: user.role },
    ACCESS_SECRET,
    { algorithm: "HS256", expiresIn: ACCESS_EXPIRES_IN }
  );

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