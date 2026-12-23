import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HttpError } from '../errors/httpError.js'

const mockPoolQuery = vi.fn()

vi.mock('../db/database.js', () => ({
  pool: {
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}))

import {
  getCompanyMembers,
  getEligibleDriversForUser,
  getMyMemberships,
  requestJoinCompany,
  updateCompanyMemberStatus,
} from './memberService.js'

describe('memberService — join, duplicate, approve, remove & verification state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates a Pending join request for a new user', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({
        rows: [{ companyId: 10, userId: 42, membershipStatus: 'Pending' }],
      })

    const result = await requestJoinCompany(10, 42)

    expect(result).toEqual({
      companyId: 10,
      userId: 42,
      membershipStatus: 'Pending',
      alreadyMember: false,
    })
  })

  it('handles duplicate join requests safely (keeps Active or re-queues Pending)', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({
        rows: [{ companyId: 10, userId: 42, membershipStatus: 'Active' }],
      })

    const activeDup = await requestJoinCompany(10, 42)
    expect(activeDup).toEqual({
      companyId: 10,
      userId: 42,
      membershipStatus: 'Active',
      alreadyMember: true,
    })

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({
        rows: [{ companyId: 10, userId: 43, membershipStatus: 'Pending' }],
      })

    const pendingDup = await requestJoinCompany(10, 43)
    expect(pendingDup).toEqual({
      companyId: 10,
      userId: 43,
      membershipStatus: 'Pending',
      alreadyMember: false,
    })
  })

  it('returns alreadyMember for the company owner on join', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [{ companyId: 10, ownerUserId: 1 }],
    })

    const result = await requestJoinCompany(10, 1)

    expect(result).toEqual({
      companyId: 10,
      userId: 1,
      membershipStatus: 'Active',
      alreadyMember: true,
    })
    expect(mockPoolQuery).toHaveBeenCalledTimes(1)
  })

  it('approves a Pending member as Active', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({
        rows: [{ companyId: 10, userId: 42, membershipStatus: 'Active' }],
      })

    const updated = await updateCompanyMemberStatus(10, 1, 42, 'Active')

    expect(updated).toEqual({
      companyId: 10,
      userId: 42,
      membershipStatus: 'Active',
    })
  })

  it('removes an existing member and blocks removing the company owner', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })

    const ownerErr = await updateCompanyMemberStatus(10, 1, 1, 'Removed').catch((e) => e)
    expect(ownerErr).toBeInstanceOf(HttpError)
    expect(ownerErr).toMatchObject({ status: 400 })

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({
        rows: [{ companyId: 10, userId: 42, membershipStatus: 'Removed' }],
      })

    const removed = await updateCompanyMemberStatus(10, 1, 42, 'Removed')
    expect(removed).toEqual({
      companyId: 10,
      userId: 42,
      membershipStatus: 'Removed',
    })
  })

  it('rejects non-managers on status changes and returns 404 for missing members', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: false }] })

    const forbidErr = await updateCompanyMemberStatus(10, 99, 42, 'Active').catch((e) => e)
    expect(forbidErr).toBeInstanceOf(HttpError)
    expect(forbidErr).toMatchObject({ status: 403 })

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({ rows: [] })

    const missingErr = await updateCompanyMemberStatus(10, 1, 999, 'Removed').catch((e) => e)
    expect(missingErr).toBeInstanceOf(HttpError)
    expect(missingErr).toMatchObject({ status: 404 })
  })

  it('lists members with fail-closed verification state (expired/unverified docs stay false)', async () => {
    const pastDate = '2020-01-01'
    const futureDate = '2030-01-01'

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ companyId: 10, ownerUserId: 1 }] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({
        rows: [
          {
            userId: 1,
            fullName: 'Owner User',
            email: 'owner@example.com',
            membershipStatus: 'Active',
            isOwner: true,
            docStatus: 'Approved',
            docExpiryDate: futureDate,
          },
          {
            userId: 42,
            fullName: 'Expired Member',
            email: 'expired@example.com',
            membershipStatus: 'Active',
            isOwner: false,
            docStatus: 'Approved',
            docExpiryDate: pastDate,
          },
          {
            userId: 43,
            fullName: 'Pending Member',
            email: 'pending@example.com',
            membershipStatus: 'Pending',
            isOwner: false,
            docStatus: null,
            docExpiryDate: null,
          },
        ],
      })

    const members = await getCompanyMembers(10, 1, false)

    expect(members).toEqual([
      {
        userId: 1,
        fullName: 'Owner User',
        email: 'owner@example.com',
        membershipStatus: 'Active',
        isOwner: true,
        isVerified: true,
        verificationStatus: 'Approved',
        expiryDate: futureDate,
      },
      {
        userId: 42,
        fullName: 'Expired Member',
        email: 'expired@example.com',
        membershipStatus: 'Active',
        isOwner: false,
        isVerified: false,
        verificationStatus: 'Approved',
        expiryDate: pastDate,
      },
      {
        userId: 43,
        fullName: 'Pending Member',
        email: 'pending@example.com',
        membershipStatus: 'Pending',
        isOwner: false,
        isVerified: false,
        verificationStatus: 'Unverified',
        expiryDate: null,
      },
    ])
  })

  it('returns memberships with ownership flags for getMyMemberships', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          companyId: 10,
          companyName: 'DriveEase Fleet',
          membershipStatus: 'Active',
          ownerUserId: 1,
        },
        {
          companyId: 22,
          companyName: 'Partner Logistics',
          membershipStatus: 'Pending',
          ownerUserId: 9,
        },
      ],
    })

    const memberships = await getMyMemberships(1)

    expect(memberships).toEqual([
      {
        companyId: 10,
        companyName: 'DriveEase Fleet',
        membershipStatus: 'Active',
        isOwner: true,
      },
      {
        companyId: 22,
        companyName: 'Partner Logistics',
        membershipStatus: 'Pending',
        isOwner: false,
      },
    ])
  })

  it('returns deduplicated eligible drivers including self and Active verified/unverified members', async () => {
    const futureDate = '2030-01-01'
    const pastDate = '2020-01-01'

    // 1. selfRows
    mockPoolQuery
      .mockResolvedValueOnce({
        rows: [
          {
            userId: 1,
            fullName: 'Owner User',
            docStatus: 'Approved',
            docExpiryDate: futureDate,
          },
        ],
      })
      // 2. managedCompanies
      .mockResolvedValueOnce({ rows: [{ companyId: 10 }] })
      // 3. listCompanyMembersWithDocs(10)
      .mockResolvedValueOnce({
        rows: [
          {
            userId: 1,
            fullName: 'Owner User',
            email: 'owner@example.com',
            membershipStatus: 'Active',
            isOwner: true,
            docStatus: 'Approved',
            docExpiryDate: futureDate,
          },
          {
            userId: 42,
            fullName: 'Active Driver',
            email: 'driver@example.com',
            membershipStatus: 'Active',
            isOwner: false,
            docStatus: 'Approved',
            docExpiryDate: futureDate,
          },
          {
            userId: 43,
            fullName: 'Expired Driver',
            email: 'expired@example.com',
            membershipStatus: 'Active',
            isOwner: false,
            docStatus: 'Approved',
            docExpiryDate: pastDate,
          },
          {
            userId: 44,
            fullName: 'Pending Member',
            email: 'pending@example.com',
            membershipStatus: 'Pending',
            isOwner: false,
            docStatus: 'Approved',
            docExpiryDate: futureDate,
          },
        ],
      })

    const drivers = await getEligibleDriversForUser(1)

    expect(drivers).toEqual([
      { userId: 1, fullName: 'Owner User', isVerified: true },
      { userId: 42, fullName: 'Active Driver', isVerified: true },
      { userId: 43, fullName: 'Expired Driver', isVerified: false },
    ])
  })
})