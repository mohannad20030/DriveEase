import { apiRequest } from './client'
import type { Company, CompanyInput, CompanyMember, CompanySearchResult, MembershipStatus, MyMembership, } from '../types/company'

// Gets the company of the logged-in user.
export async function getMyCompany(): Promise<Company> {
  const response = await apiRequest<{ company: Company }>('/companies/me')
  return response.company
}

// Updates the company of the logged-in user.
export async function updateMyCompany(input: CompanyInput): Promise<Company> {
  const response = await apiRequest<{ company: Company }>('/companies/me', { method: 'PUT', body: input })
  return response.company
}

// Finds companies by name.
export async function searchCompanies(search: string): Promise<CompanySearchResult[]> {
  const response = await apiRequest<{ companies: CompanySearchResult[] }>('/companies/search', { query: { search } })
  return response.companies
}

// Gets the companies that the user joined or asked to join.
export async function getMyMemberships(): Promise<MyMembership[]> {
  const response = await apiRequest<{ memberships: MyMembership[] }>('/companies/memberships/me')
  return response.memberships
}

// Asks to join a company.
export function requestToJoin(companyId: number): Promise<void> {
  return apiRequest(`/companies/${companyId}/join`, { method: 'POST' })
}

// Gets the members of my company.
export async function getMembers(): Promise<CompanyMember[]> {
  const response = await apiRequest<{ members: CompanyMember[] }>('/companies/me/members')
  return response.members
}

// Accepts, rejects or removes a member.
export function updateMemberStatus(userId: number, membershipStatus: MembershipStatus): Promise<void> {
  return apiRequest(`/companies/me/members/${userId}`, { method: 'PATCH', body: { membershipStatus } })
}

export interface EligibleDriver {
  userId: number
  fullName: string
  isVerified: boolean
}

// Gets the people that can be chosen as drivers.
export async function getEligibleDrivers(): Promise<EligibleDriver[]> {
  const response = await apiRequest<{ drivers: EligibleDriver[] }>('/companies/me/drivers')
  return response.drivers
}