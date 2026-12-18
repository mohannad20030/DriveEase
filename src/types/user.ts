export type Role = 'Admin' | 'Customer'
export type AccountStatus = 'Pending' | 'Active' | 'Suspended' | 'Deactivated'
export type CustomerType = 'Individual' | 'Company'

export interface User {
  id: number
  fullName: string
  email: string
  phone: string | null
  role: Role
  accountStatus: AccountStatus
  profileImageUrl: string | null
  createdAt: string
  customerType: CustomerType | null
  companyId: number | null
  isVerified: boolean
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  fullName: string
  email: string
  phone: string
  password: string
  customerType: CustomerType
  companyName?: string
  registrationNumber?: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface UpdateProfileInput {
  fullName: string
  phone: string
  profileImageUrl?: string | null
}
