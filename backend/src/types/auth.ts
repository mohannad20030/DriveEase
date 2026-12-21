export type SystemRole = "Admin" | "Customer";
export type CustomerType = "Individual" | "Company";
export type AccountStatus = "Pending" | "Active" | "Suspended" | "Deactivated";

export interface JwtPayload {
  sub: string;
  role: SystemRole;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: number;
  role: SystemRole;
  accountStatus: AccountStatus;
}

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

export const BLOCKED_STATUSES: AccountStatus[] = ["Suspended", "Deactivated"];

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
