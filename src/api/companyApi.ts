import { apiRequest } from './client'
import type { Company, CompanyInput, CompanyMember, InvitedDriver, MyMembership, } from '../types/company'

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

// Gets the companies and the invitations of the logged-in user.
export async function getMyMemberships(): Promise<MyMembership[]> {
  const response = await apiRequest<{ memberships: MyMembership[] }>('/companies/memberships/me')
  return response.memberships
}

// Answers an invitation to become a driver of a company.
export function answerInvitation(companyId: number, accept: boolean): Promise<void> {
  return apiRequest(`/companies/invitations/${companyId}`, { method: 'PATCH', body: { accept } })
}

// Invites a customer by email to become a driver of my company.
export async function inviteDriver(email: string): Promise<InvitedDriver> {
  const response = await apiRequest<{ invitation: InvitedDriver }>('/companies/me/invitations', { method: 'POST', body: { email } })
  return response.invitation
}

// Gets the members of my company.
export async function getMembers(): Promise<CompanyMember[]> {
  const response = await apiRequest<{ members: CompanyMember[] }>('/companies/me/members')
  return response.members
}

// Removes a member, or cancels an invitation.
export function removeMember(userId: number): Promise<void> {
  return apiRequest(`/companies/me/members/${userId}`, { method: 'PATCH', body: { membershipStatus: 'Removed' } })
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