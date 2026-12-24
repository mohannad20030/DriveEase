import { apiRequest } from './client'
import type {
  Company,
  CompanyInput,
  CompanyMember,
  CompanySearchResult,
  MembershipStatus,
  MyMembership,
} from '../types/company'

type MembersResponse = CompanyMember[] | { members?: CompanyMember[]; data?: CompanyMember[] }
type SearchCompaniesResponse =
  | CompanySearchResult[]
  | { companies?: CompanySearchResult[]; data?: CompanySearchResult[] }
type MembershipsResponse =
  | MyMembership[]
  | { memberships?: MyMembership[]; data?: MyMembership[] }

function unwrapMembers(payload: MembersResponse): CompanyMember[] {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.members)) return payload.members
  if (Array.isArray(payload.data)) return payload.data
  return []
}

function unwrapSearchCompanies(payload: SearchCompaniesResponse): CompanySearchResult[] {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.companies)) return payload.companies
  if (Array.isArray(payload.data)) return payload.data
  return []
}

function unwrapMemberships(payload: MembershipsResponse): MyMembership[] {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.memberships)) return payload.memberships
  if (Array.isArray(payload.data)) return payload.data
  return []
}

export function getMyCompany(): Promise<Company> {
  return apiRequest('/companies/me')
}

export function updateMyCompany(input: CompanyInput): Promise<Company> {
  return apiRequest('/companies/me', { method: 'PUT', body: input })
}

export async function searchCompanies(search: string): Promise<CompanySearchResult[]> {
  const payload = await apiRequest<SearchCompaniesResponse>('/companies/search', {
    query: { search },
  })
  return unwrapSearchCompanies(payload)
}

export async function getMyMemberships(): Promise<MyMembership[]> {
  const payload = await apiRequest<MembershipsResponse>('/companies/memberships/me')
  return unwrapMemberships(payload)
}

export function requestToJoin(companyId: number): Promise<MyMembership> {
  return apiRequest(`/companies/${companyId}/join`, { method: 'POST' })
}

export async function getMembers(): Promise<CompanyMember[]> {
  const payload = await apiRequest<MembersResponse>('/companies/me/members')
  return unwrapMembers(payload)
}

export function updateMemberStatus(
  memberId: number,
  membershipStatus: MembershipStatus,
): Promise<CompanyMember> {
  return apiRequest(`/companies/me/members/${memberId}`, {
    method: 'PATCH',
    body: { membershipStatus },
  })
}

export interface EligibleDriver {
  userId: number
  fullName: string
  isVerified: boolean
}

/** People a booking can be assigned to: the customer themself, plus active company members for managers. */
export async function getEligibleDrivers(): Promise<EligibleDriver[]> {
  const response = await apiRequest<{ drivers: EligibleDriver[] }>('/companies/me/drivers')
  return response.drivers
}