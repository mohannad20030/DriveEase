/** Shared helpers for the auth tests. Not used by the app itself. */
import type { AuthUser, PublicUser } from "../types/auth.js";
import { signAccessToken } from "../utils/jwt.js";

export const TEST_JWT_SECRET = "test-secret-only-used-by-the-automated-tests";

// Makes a fake user for the tests.
export function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: 7,
    fullName: "Sara Haddad",
    email: "sara@example.com",
    phone: "+961 70 123 456",
    role: "Customer",
    accountStatus: "Active",
    profileImageUrl: null,
    createdAt: "2026-12-20T10:00:00.000Z",
    customerType: "Individual",
    companyId: null,
    isVerified: false,
    ...overrides,
  };
}

export const TEST_ADMIN: AuthUser = { id: 1, role: "Admin", accountStatus: "Active" };
export const TEST_CUSTOMER: AuthUser = { id: 7, role: "Customer", accountStatus: "Active" };

// Finds the fake admin or the fake customer by id.
export async function findTestUser(id: number): Promise<AuthUser | null> {
  if (id === TEST_ADMIN.id) return TEST_ADMIN;
  if (id === TEST_CUSTOMER.id) return TEST_CUSTOMER;
  return null;
}

// Reads the login token from the cookie of an answer.
export function loginTokenFrom(res: { headers: Record<string, unknown> }): string {
  const cookie = String(res.headers["set-cookie"]);
  return /access_token=([^;]+)/.exec(cookie)?.[1] ?? "";
}

// Makes a login token for a fake user.
export function loginTokenFor(user: AuthUser): string {
  return signAccessToken({ sub: String(user.id), role: user.role });
}
