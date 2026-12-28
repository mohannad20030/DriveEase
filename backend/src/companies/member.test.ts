import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HttpError } from '../errors/httpError.js'

const mockPoolQuery = vi.fn()

vi.mock('../db/database.js', () => ({
  pool: {
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}))

import { getCompanyMembers, getMyMemberships, updateCompanyMemberStatus, } from './memberService.js'

describe('memberService — remove & verification state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

  it('lists members and shows who is verified', async () => {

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
            isVerified: true,
          },
          {
            userId: 42,
            fullName: 'Member Without License',
            email: 'member@example.com',
            membershipStatus: 'Active',
            isOwner: false,
            docStatus: 'Approved',
            isVerified: false,
          },
          {
            userId: 43,
            fullName: 'Pending Member',
            email: 'pending@example.com',
            membershipStatus: 'Pending',
            isOwner: false,
            docStatus: null,
            isVerified: false,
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
      },
      {
        userId: 42,
        fullName: 'Member Without License',
        email: 'member@example.com',
        membershipStatus: 'Active',
        isOwner: false,
        isVerified: false,
        verificationStatus: 'Approved',
      },
      {
        userId: 43,
        fullName: 'Pending Member',
        email: 'pending@example.com',
        membershipStatus: 'Pending',
        isOwner: false,
        isVerified: false,
        verificationStatus: 'Unverified',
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
})
