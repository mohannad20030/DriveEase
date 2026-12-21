/** The values below match the CHECK rules in db/schema.sql and the frontend's types/user.ts. */
export type SystemRole = "Admin" | "Customer";
export type CustomerType = "Individual" | "Company";
export type AccountStatus = "Pending" | "Active" | "Suspended" | "Deactivated";

export interface JwtPayload {
  sub: string; // String(users.id)
  role: SystemRole;
  iat?: number;
  exp?: number;
}

/** The logged-in user, attached to req.user by the authenticate middleware. */
export interface AuthUser {
  id: number;
  role: SystemRole;
  accountStatus: AccountStatus;
  customerType: CustomerType | null;
  companyId: number | null;
}

/** What the API sends to the website about a user (never the password hash). */
export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: SystemRole;
  accountStatus: AccountStatus;
  profileImageUrl: string | null;
  createdAt: string;
  customerType: CustomerType | null;
  companyId: number | null;
  isVerified: boolean;
}

/** Accounts in these states can't log in or use their token. */
export const BLOCKED_STATUSES: readonly AccountStatus[] = ["Suspended", "Deactivated"];

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
