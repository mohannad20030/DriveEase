export type SystemRole = "ADMIN" | "CUSTOMER";
export type CustomerType = "INDIVIDUAL" | "COMPANY";
export type VerificationStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "RESUBMISSION_REQUIRED";

export interface JwtPayload {
  sub: string; // String(users.id)
  role: SystemRole;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: number;
  role: SystemRole;
  accountStatus: string;
  customerType: CustomerType | null;
  companyId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}