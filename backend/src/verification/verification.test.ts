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
  isDriverEligibleForBooking,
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
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 10, verificationStatus: 'Pending' }],
      }) // SELECT ... FOR UPDATE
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
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // INSERT notifications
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
    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      [5, 'Verification approved', 'Your Driver License has been approved.'],
    )
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('does not notify again when an already Approved document is approved again', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 10, verificationStatus: 'Approved' }],
      }) // SELECT ... FOR UPDATE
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
        rows: [{ id: 100, reviewedAt: '2026-12-23T10:00:00.000Z' }],
      }) // INSERT verification_reviews
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // COMMIT

    const result = await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'user',
      documentId: 10,
      action: 'approve',
    })

    expect(result.verificationStatus).toBe('Approved')
    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO verification_reviews'),
      [10, null, 1, 'Approved', null],
    )
    expect(mockClientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      expect.anything(),
    )
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('does not notify again when an already Rejected document is rejected again', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 10, verificationStatus: 'Rejected' }] })
      .mockResolvedValueOnce({ rows: [{
        id: 10,
        userId: 5,
        documentType: 'Passport',
        documentSide: null,
        fileUrl: 'secret.pdf',
        verificationStatus: 'Rejected',
        expiryDate: null,
        uploadedAt: '2026-12-01T00:00:00.000Z',
      }] })
      .mockResolvedValueOnce({ rows: [{ id: 101, reviewedAt: '2026-12-23T10:00:00.000Z' }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // COMMIT

    await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'user',
      documentId: 10,
      action: 'reject',
      notes: 'Document is not readable.',
    })

    expect(mockClientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      expect.anything(),
    )
    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO verification_reviews'),
      [10, null, 1, 'Rejected', 'Document is not readable.'],
    )
  })

  it('notifies the company profile owner when a company document decision changes', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 20, verificationStatus: 'Pending' }] })
      .mockResolvedValueOnce({ rows: [{
        id: 20,
        companyId: 42,
        documentType: 'Registration Certificate',
        fileUrl: 'secret.pdf',
        verificationStatus: 'Approved',
        uploadedAt: '2026-12-01T00:00:00.000Z',
      }] })
      .mockResolvedValueOnce({ rows: [{ id: 102, reviewedAt: '2026-12-23T10:00:00.000Z' }] })
      .mockResolvedValueOnce({ rows: [{ userId: 9 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // INSERT notifications
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // COMMIT

    await reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'company',
      documentId: 20,
      action: 'approve',
    })

    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('FROM companies'),
      [42],
    )
    expect(mockClientQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      [9, 'Verification approved', 'Your company document has been approved.'],
    )
  })

  it('rolls back the verification change if creating its notification fails', async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 10, verificationStatus: 'Pending' }] })
      .mockResolvedValueOnce({ rows: [{
        id: 10,
        userId: 5,
        documentType: 'National ID',
        documentSide: null,
        fileUrl: 'secret.pdf',
        verificationStatus: 'Approved',
        expiryDate: null,
        uploadedAt: '2026-12-01T00:00:00.000Z',
      }] })
      .mockResolvedValueOnce({ rows: [{ id: 103, reviewedAt: '2026-12-23T10:00:00.000Z' }] })
      .mockRejectedValueOnce(new Error('notification insert failed'))
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // ROLLBACK

    await expect(reviewDocumentAsAdmin({
      adminId: 1,
      kind: 'user',
      documentId: 10,
      action: 'approve',
    })).rejects.toThrow('notification insert failed')

    expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK')
    expect(mockClientQuery).not.toHaveBeenCalledWith('COMMIT')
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

describe('verificationService - driver assignment eligibility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const validLicenseSides = [
    { documentType: 'Driving License', documentSide: 'Front', verificationStatus: 'Approved', expiryDate: '2999-01-01' },
    { documentType: 'Driving License', documentSide: 'Back', verificationStatus: 'Approved', expiryDate: '2999-01-01' },
  ]

  it.each(['National ID', 'Passport'])(
    'accepts an approved %s with approved, unexpired front and back licence documents',
    async (documentType) => {
      mockPoolQuery.mockResolvedValueOnce({
        rows: [
          { documentType, documentSide: null, verificationStatus: 'Approved', expiryDate: null },
          ...validLicenseSides,
        ],
      })

      await expect(isDriverEligibleForBooking(7)).resolves.toBe(true)
    },
  )

  it('rejects a driver with no identity document despite valid approved licence sides', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: validLicenseSides })

    await expect(isDriverEligibleForBooking(7)).resolves.toBe(false)
  })

  it('does not accept the inconsistent legacy test labels as document types', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        { documentType: 'ID', documentSide: null, verificationStatus: 'Approved', expiryDate: null },
        { documentType: 'Driver License', documentSide: 'Front', verificationStatus: 'Approved', expiryDate: '2999-01-01' },
        { documentType: 'Driver License', documentSide: 'Back', verificationStatus: 'Approved', expiryDate: '2999-01-01' },
      ],
    })

    await expect(isDriverEligibleForBooking(7)).resolves.toBe(false)
  })

  it.each([
    { documentType: 'National ID', verificationStatus: 'Pending' },
    { documentType: 'Passport', verificationStatus: 'Rejected' },
  ])('rejects an identity document that is not Approved: $documentType $verificationStatus', async (identity) => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        { ...identity, documentSide: null, expiryDate: null },
        ...validLicenseSides,
      ],
    })

    await expect(isDriverEligibleForBooking(7)).resolves.toBe(false)
  })

  it.each([
    { name: 'missing', rows: [] },
    {
      name: 'unapproved',
      rows: [{ documentType: 'Driving License', documentSide: 'Front', verificationStatus: 'Pending', expiryDate: '2999-01-01' }],
    },
    {
      name: 'expired',
      rows: [{ documentType: 'Driving License', documentSide: 'Front', verificationStatus: 'Approved', expiryDate: '2000-01-01' }],
    },
    {
      name: 'without an expiry date',
      rows: [{ documentType: 'Driving License', documentSide: 'Front', verificationStatus: 'Approved', expiryDate: null }],
    },
  ])('rejects a $name licence side', async ({ rows }) => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        { documentType: 'National ID', documentSide: null, verificationStatus: 'Approved', expiryDate: null },
        ...validLicenseSides.filter((doc) => doc.documentSide !== 'Front'),
        ...rows,
      ],
    })

    await expect(isDriverEligibleForBooking(7)).resolves.toBe(false)
  })

  it.each([
    { name: 'missing', backSide: null },
    {
      name: 'not Approved',
      backSide: { documentType: 'Driving License', documentSide: 'Back', verificationStatus: 'Pending', expiryDate: '2999-01-01' },
    },
  ])('rejects a driver when the licence back side is $name', async ({ backSide }) => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        { documentType: 'National ID', documentSide: null, verificationStatus: 'Approved', expiryDate: null },
        validLicenseSides[0],
        ...(backSide ? [backSide] : []),
      ],
    })

    await expect(isDriverEligibleForBooking(7)).resolves.toBe(false)
  })

  it('uses the supplied transaction client when checking driver eligibility', async () => {
    mockClientQuery.mockResolvedValueOnce({
      rows: [
        { documentType: 'Passport', documentSide: null, verificationStatus: 'Approved', expiryDate: null },
        ...validLicenseSides,
      ],
    })
    const client = { query: mockClientQuery } as never

    await expect(isDriverEligibleForBooking(7, client)).resolves.toBe(true)

    expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('FROM user_documents'), [7])
    expect(mockPoolQuery).not.toHaveBeenCalled()
  })
})
