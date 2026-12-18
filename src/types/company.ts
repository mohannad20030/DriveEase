export type MembershipStatus = 'Pending' | 'Active' | 'Rejected' | 'Removed'

export interface Company {
  id: number
  customerProfileId: number
  companyName: string
  registrationNumber: string | null
  address: string | null
  contactEmail: string | null
  contactPhone: string | null
}

export interface CompanyMember {
  id: number
  companyId: number
  userId: number
  fullName: string
  email: string
  phone: string | null
  membershipStatus: MembershipStatus
  isVerified: boolean
}

export interface CompanySearchResult {
  id: number
  companyName: string
  address: string | null
}

export interface MyMembership {
  id: number
  companyId: number
  companyName: string
  membershipStatus: MembershipStatus
}

export type CompanyInput = Omit<Company, 'id' | 'customerProfileId'>
