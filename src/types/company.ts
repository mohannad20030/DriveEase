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
  userId: number
  fullName: string
  email: string | null
  membershipStatus: MembershipStatus
  isOwner: boolean
  isVerified: boolean
}

export interface CompanySearchResult {
  id: number
  companyName: string
  address: string | null
}

export interface MyMembership {
  companyId: number
  companyName: string
  membershipStatus: MembershipStatus
}

export type CompanyInput = Omit<Company, 'id' | 'customerProfileId'>
