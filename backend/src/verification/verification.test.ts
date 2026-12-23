import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HttpError } from '../errors/httpError.js'
import {
  ACTION_TO_STATUS,
  isVerified,
  type ReviewAction,
  type VerificationStatus,
} from './verificationPolicy.js'

// Mock pg pool before importing verificationService
const mockClientQuery = vi.fn()
const mockClientRelease = vi.fn()
const mockPoolConnect = vi.fn()
const mockPoolQuery = vi.fn()

vi.mock('../db/database.js', () => ({
  pool: {
    connect: (...args: unknown[]) => mockPoolConnect(...args),
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}))

import {
  getAdminDocumentQueue,
  isCompanyVerifiedForBooking,
  isUserVerifiedForBooking,
  reviewDocumentAsAdmin,
} from './verificationService.js'

describe('verificationPolicy — review decisions & isVerified', () => {
  it('maps review actions to capitalized PostgreSQL decisions', () => {
    const expected: Record<ReviewAction, VerificationStatus> = {
      approve: 'Approved',
      reject: 'Rejected',
      resubmit: 'Resubmission Required',
    }

    expect(ACTION_TO_STATUS).toEqual(expected)
  })

  it('returns true only when status is Approved and not expired', () => {
    const now = new Date('2026-12-23T12:00:00.000Z')

    expect(isVerified({ verificationStatus: 'Approved', expiryDate: null }, now)).toBe(true)
    expect(isVerified({ verificationStatus: 'Approved', expiryDate: '2026-12-23' }, now)).toBe(true)
    expect(isVerified({ verificationStatus: 'Approved', expiryDate: '2027-06-01' }, now)).toBe(true)
  })

  it('returns false for non-Approved statuses', () => {
    const now = new Date('2026-12-23T12:00:00.000Z')
    const statuses: VerificationStatus[] = ['Pending', 'Rejected', 'Resubmission Required']

    for (const status of statuses) {
      expect(isVerified({ verificationStatus: status, expiryDate: '2028-01-01' }, now)).toBe(
        false,
      )
    }
    expect(isVerified(null, now)).toBe(false)
    expect(isVerified(undefined, now)).toBe(false)
  })

  it('returns false for expired or unparseable expiry dates (fail closed)', () => {
    const now = new Date('2026-12-23T12:00:00.000Z')

    expect(isVerified({ verificationStatus: 'Approved', expiryDate: '2026-12-22' }, now)).toBe(
      false,
    )
    expect(
      isVerified({ verificationStatus: 'Approved', expiryDate: '2026-12-23T11:59:59.000Z' }, now),
    ).toBe(false)
    expect(isVerified({ verificationStatus: 'Approved', expiryDate: 'not-a-date' }, now)).toBe(
      false,
    )
  })
})

describe('verificationService — transactional review & status updates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPoolConnect.mockResolvedValue({
      query: mockClientQuery,
      release: mockClientRelease,
    })
  })

  it('approves a user document inside a transaction and inserts XOR user review', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 10 }] }) // SELECT ... FOR UPDATE
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: 10,
            userId: 5,
            documentType: 'Driver License',
            documentSide: 'Front',
            fileUrl: 'secret.pdf',
            verificationStatus: 'Approved',
            expiryDate: '2029-01-01',
            uploadedAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      }) // UPDATE user_documents
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 99, reviewedAt: '2026-12-23T10:00:00.000Z' }],
      }) // INSERT verification_reviews
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // COMMIT

    const result = await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'user',
      documentId: 10,
      action: 'approve',
    })

    expect(result).toEqual({
      kind: 'user',
      documentId: 10,
      decision: 'Approved',
      verificationStatus: 'Approved',
      reviewId: 99,
      reviewedAt: '2026-12-23T10:00:00.000Z',
    })

    // Verify XOR params on INSERT verification_reviews: (document_id, company_document_id, admin_id, decision, notes)
    const insertCall = mockClientQuery.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO verification_reviews'),
    )
    expect(insertCall?.[1]).toEqual([10, null, 1, 'Approved', null])
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('rejects missing notes on reject and resubmit before opening a DB transaction', async () => {
    const rejectError = await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'user',
      documentId: 10,
      action: 'reject',
      notes: '   ',
    }).catch((err) => err)

    expect(rejectError).toBeInstanceOf(HttpError)
    expect(rejectError).toMatchObject({ status: 400 })

    const resubmitError = await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'company',
      documentId: 4,
      action: 'resubmit',
      notes: '',
    }).catch((err) => err)

    expect(resubmitError).toBeInstanceOf(HttpError)
    expect(resubmitError).toMatchObject({ status: 400 })

    expect(mockPoolConnect).not.toHaveBeenCalled()
  })

  it('rolls back and releases client if company document is not found', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // SELECT ... FOR UPDATE (missing)
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // ROLLBACK

    const notFoundError = await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'company',
      documentId: 999,
      action: 'reject',
      notes: 'Blurry registration copy',
    }).catch((err) => err)

    expect(notFoundError).toBeInstanceOf(HttpError)
    expect(notFoundError).toMatchObject({ status: 404 })

    expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK')
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('defaults invalid queue status filters back to Pending', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [] })

    await getAdminDocumentQueue('BOGUS_STATUS')

    expect(mockPoolQuery).toHaveBeenCalledWith(expect.any(String), ['Pending'])
  })
})

describe('verificationService — verified-customer booking rules', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns true for user booking eligibility only when at least one doc is verified', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          userId: 7,
          documentType: 'ID',
          documentSide: 'Front',
          fileUrl: 'a.jpg',
          verificationStatus: 'Pending',
          expiryDate: '2030-01-01',
          uploadedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          id: 2,
          userId: 7,
          documentType: 'Driver License',
          documentSide: 'Front',
          fileUrl: 'b.jpg',
          verificationStatus: 'Approved',
          expiryDate: '2030-01-01',
          uploadedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    })

    await expect(isUserVerifiedForBooking(7)).resolves.toBe(true)
  })

  it('returns false for company booking eligibility when no company doc is Approved', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 3,
          companyId: 2,
          documentType: 'Commercial Register',
          fileUrl: 'c.pdf',
          verificationStatus: 'Resubmission Required',
          uploadedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    })

    await expect(isCompanyVerifiedForBooking(2)).resolves.toBe(false)
  })

  it('uses the supplied transaction client when checking user verification', async () => {
    mockClientQuery.mockResolvedValueOnce({
      rows: [
        {
          verificationStatus: 'Approved',
          expiryDate: '2090-01-01',
        },
      ],
    })
    const client = { query: mockClientQuery } as never

    await expect(isUserVerifiedForBooking(7, client)).resolves.toBe(true)

    expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('FROM user_documents'), [7])
    expect(mockPoolQuery).not.toHaveBeenCalled()
  })

  it('uses the supplied transaction client when checking company verification', async () => {
    mockClientQuery.mockResolvedValueOnce({
      rows: [{ verificationStatus: 'Approved' }],
    })
    const client = { query: mockClientQuery } as never

    await expect(isCompanyVerifiedForBooking(2, client)).resolves.toBe(true)

    expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('FROM company_documents'), [2])
    expect(mockPoolQuery).not.toHaveBeenCalled()
  })
})
