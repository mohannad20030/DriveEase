import { apiRequest } from './client'
import type { Company, CompanyInput, CompanyMember, CompanySearchResult, MembershipStatus, MyMembership } from '../types/company'

export function getMyCompany(): Promise<Company> {
  return apiRequest('/companies/me')
}

export function updateMyCompany(input: CompanyInput): Promise<Company> {
  return apiRequest('/companies/me', { method: 'PUT', body: input })
}

export function searchCompanies(search: string): Promise<CompanySearchResult[]> {
  return apiRequest('/companies/search', { query: { search } })
}

export function getMyMemberships(): Promise<MyMembership[]> {
  return apiRequest('/companies/memberships/me')
}

export function requestToJoin(companyId: number): Promise<MyMembership> {
  return apiRequest(`/companies/${companyId}/join`, { method: 'POST' })
}

export function getMembers(): Promise<CompanyMember[]> {
  return apiRequest('/companies/me/members')
}

export function updateMemberStatus(memberId: number, membershipStatus: MembershipStatus): Promise<CompanyMember> {
  return apiRequest(`/companies/me/members/${memberId}`, { method: 'PATCH', body: { membershipStatus } })
}

export interface EligibleDriver {
  userId: number
  fullName: string
  isVerified: boolean
}

/** People a booking can be assigned to: the customer themself, plus active company members for managers. */
export function getEligibleDrivers(): Promise<EligibleDriver[]> {
  return apiRequest('/companies/me/drivers')
}
