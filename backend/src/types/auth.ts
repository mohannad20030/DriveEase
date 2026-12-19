export type SystemRole = "ADMIN" | "CUSTOMER";
export type CustomerType = "INDIVIDUAL" | "COMPANY";
export type VerificationStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "RESUBMISSION_REQUIRED";

export interface JwtPayload {
  sub: string; // users.id
  role: SystemRole;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: string;
  role: SystemRole;
  customerType: CustomerType | null;
  verificationStatus: VerificationStatus;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}