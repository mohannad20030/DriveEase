import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, includesText, isUserVerified, log, nextId, notify, save } from './mockDb'
import type { Company, CompanyInput, CompanyMember, CompanySearchResult, MembershipStatus, MyMembership } from '../types/company'

function myCompany() {
  const user = currentUser()!
  const company = db().companies.find((c) => c.managerUserId === user.id)
  if (!company) throw new ApiError(403, 'Only company managers can do this.')
  return { user, company }
}

function stripManager(company: Company & { managerUserId: number }): Company {
  const { managerUserId: _m, ...rest } = company
  void _m
  return rest
}

export function getMyCompany(): Promise<Company> {
  if (USE_MOCKS) return mock(() => stripManager(myCompany().company))
  return apiRequest('/companies/me')
}

export function updateMyCompany(input: CompanyInput): Promise<Company> {
  if (USE_MOCKS)
    return mock(() => {
      const { user, company } = myCompany()
      if (
        input.registrationNumber &&
        db().companies.some((c) => c.id !== company.id && c.registrationNumber === input.registrationNumber)
      ) {
        throw new ApiError(409, 'Another company uses this registration number.', {
          registrationNumber: 'Already registered.',
        })
      }
      Object.assign(company, input)
      log(user.id, 'Updated company information', 'companies', company.id)
      save()
      return stripManager(company)
    })
  return apiRequest('/companies/me', { method: 'PUT', body: input })
}

export function searchCompanies(search: string): Promise<CompanySearchResult[]> {
  if (USE_MOCKS)
    return mock(() =>
      db()
        .companies.filter((c) => includesText([c.companyName, c.address], search))
        .slice(0, 8)
        .map((c) => ({ id: c.id, companyName: c.companyName, address: c.address })),
    )
  return apiRequest('/companies/search', { query: { search } })
}

export function getMyMemberships(): Promise<MyMembership[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      return d.members
        .filter((m) => m.userId === user.id)
        .map((m) => ({
          id: m.id,
          companyId: m.companyId,
          companyName: d.companies.find((c) => c.id === m.companyId)?.companyName ?? 'Unknown company',
          membershipStatus: m.membershipStatus,
        }))
    })
  return apiRequest('/companies/memberships/me')
}

export function requestToJoin(companyId: number): Promise<MyMembership> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      const company = d.companies.find((c) => c.id === companyId)
      if (!company) throw new ApiError(404, 'Company not found.')
      if (company.managerUserId === user.id) throw new ApiError(400, 'You already manage this company.')
      let member = d.members.find((m) => m.companyId === companyId && m.userId === user.id)
      if (member && (member.membershipStatus === 'Pending' || member.membershipStatus === 'Active')) {
        throw new ApiError(409, `Your membership is already ${member.membershipStatus.toLowerCase()}.`)
      }
      if (member) member.membershipStatus = 'Pending'
      else {
        member = { id: nextId(), companyId, userId: user.id, membershipStatus: 'Pending' }
        d.members.push(member)
      }
      notify(company.managerUserId, 'New join request', `${user.fullName} asked to join ${company.companyName}.`)
      log(user.id, 'Requested to join company', 'company_members', member.id)
      save()
      return { id: member.id, companyId, companyName: company.companyName, membershipStatus: member.membershipStatus }
    })
  return apiRequest(`/companies/${companyId}/join`, { method: 'POST' })
}

export function getMembers(): Promise<CompanyMember[]> {
  if (USE_MOCKS)
    return mock(() => {
      const { company } = myCompany()
      const d = db()
      return d.members
        .filter((m) => m.companyId === company.id)
        .map((m) => {
          const u = d.users.find((x) => x.id === m.userId)!
          return { ...m, fullName: u.fullName, email: u.email, phone: u.phone, isVerified: isUserVerified(u.id) }
        })
    })
  return apiRequest('/companies/me/members')
}

export function updateMemberStatus(memberId: number, membershipStatus: MembershipStatus): Promise<CompanyMember> {
  if (USE_MOCKS)
    return mock(() => {
      const { user, company } = myCompany()
      const d = db()
      const member = d.members.find((m) => m.id === memberId && m.companyId === company.id)
      if (!member) throw new ApiError(404, 'Member not found.')
      member.membershipStatus = membershipStatus
      const u = d.users.find((x) => x.id === member.userId)!
      const verb = { Active: 'approved', Rejected: 'rejected', Removed: 'removed', Pending: 'reset' }[membershipStatus]
      notify(u.id, 'Company membership updated', `${company.companyName} ${verb} your membership.`)
      log(user.id, `Set member status to ${membershipStatus}`, 'company_members', member.id)
      save()
      return { ...member, fullName: u.fullName, email: u.email, phone: u.phone, isVerified: isUserVerified(u.id) }
    })
  return apiRequest(`/companies/me/members/${memberId}`, { method: 'PATCH', body: { membershipStatus } })
}

export interface EligibleDriver {
  userId: number
  fullName: string
  isVerified: boolean
}

/** People a booking can be assigned to: the customer themself, plus active company members for managers. */
export function getEligibleDrivers(): Promise<EligibleDriver[]> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const d = db()
      const drivers: EligibleDriver[] = [{ userId: user.id, fullName: `${user.fullName} (me)`, isVerified: isUserVerified(user.id) }]
      const company = d.companies.find((c) => c.managerUserId === user.id)
      if (company) {
        d.members
          .filter((m) => m.companyId === company.id && m.membershipStatus === 'Active')
          .forEach((m) => {
            const u = d.users.find((x) => x.id === m.userId)!
            drivers.push({ userId: u.id, fullName: u.fullName, isVerified: isUserVerified(u.id) })
          })
      }
      return drivers
    })
  return apiRequest('/companies/me/drivers')
}
