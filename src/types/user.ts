import type { CompanyDocument, UserDocument } from './document'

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

export interface CustomerBooking {
  id: number
  bookingStatus: string
  totalAmount: number | null
  createdAt: string
  cars: string
}

export interface CustomerDetails extends User {
  documents: UserDocument[]
  companyDocuments: CompanyDocument[]
  bookings: CustomerBooking[]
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
}
