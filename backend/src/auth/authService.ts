import { createCustomerWithProfile, findUserByEmail } from "./authRepository.js";
import { LoginInput, RegisterInput } from "./authValidation.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { signAccessToken } from "../utils/jwt.js";

function getPgCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    return String((err as { code?: unknown }).code);
  }
  return undefined;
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