import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HttpError } from '../errors/httpError.js'

const mockPoolQuery = vi.fn()

vi.mock('../db/database.js', () => ({
  pool: {
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}))

import {
  getCompanyBookingsForUser,
  getCompanyInvoicesForUser,
  getCompanyPaymentsForUser,
} from './companyService.js'

const existingCompanyRow = {
  id: 77,
  customerProfileId: 12,
  companyName: 'DriveEase Fleet SARL',
  registrationNumber: 'REG-2026-001',
  address: 'Beirut',
  contactEmail: 'fleet@driveease.example',
  contactPhone: '+96170000000',
}

describe('companyService — company billing records access control & tenant isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 404 when the company does not exist', async () => {
    mockPoolQuery.mockResolvedValueOnce({ rows: [] }) // findCompanyById

    const err = await getCompanyBookingsForUser(999, 5, 'Customer').catch((e) => e)

    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 404 })
    expect(mockPoolQuery).toHaveBeenCalledTimes(1)
  })

  it('blocks non-manager / non-active members with 403 for bookings, payments, and invoices', async () => {
    for (const fn of [
      getCompanyBookingsForUser,
      getCompanyPaymentsForUser,
      getCompanyInvoicesForUser,
    ]) {
      mockPoolQuery
        .mockResolvedValueOnce({ rows: [existingCompanyRow] }) // findCompanyById
        .mockResolvedValueOnce({ rows: [{ allowed: false }] }) // canUserManageCompany

      const err = await fn(77, 88, 'Customer').catch((e) => e)

      expect(err).toBeInstanceOf(HttpError)
      expect(err).toMatchObject({ status: 403 })
    }
  })

  it('returns company-scoped bookings for an authorized manager/member', async () => {
    const rows = [
      {
        id: 10,
        userId: 5,
        companyId: 77,
        bookingStatus: 'Approved',
        totalAmount: '300.00',
        createdAt: '2026-12-01T10:00:00.000Z',
        holdExpiresAt: null,
      },
    ]

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [existingCompanyRow] }) // findCompanyById
      .mockResolvedValueOnce({ rows: [{ allowed: true }] }) // canUserManageCompany
      .mockResolvedValueOnce({ rows }) // listBookingsByCompanyId

    const result = await getCompanyBookingsForUser(77, 5, 'Customer')

    expect(result).toEqual(rows)
    expect(mockPoolQuery.mock.calls[2]?.[1]).toEqual([77])
  })

  it('returns company-scoped payments for an authorized manager/member', async () => {
    const rows = [
      {
        id: 20,
        bookingId: 10,
        companyId: 77,
        amount: '300.00',
        paymentMethod: 'Card',
        paymentStatus: 'Paid',
        transactionReference: 'TX-100',
        createdAt: '2026-12-01T10:05:00.000Z',
      },
    ]

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [existingCompanyRow] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({ rows })

    const result = await getCompanyPaymentsForUser(77, 5, 'Customer')

    expect(result).toEqual(rows)
    expect(mockPoolQuery.mock.calls[2]?.[1]).toEqual([77])
  })

  it('returns company-scoped invoices for an authorized manager/member', async () => {
    const rows = [
      {
        id: 30,
        bookingId: 10,
        companyId: 77,
        invoiceNumber: 'INV-2026-001',
        totalAmount: '300.00',
        issueDate: '2026-12-01T10:05:00.000Z',
        invoiceStatus: 'Paid',
      },
    ]

    mockPoolQuery
      .mockResolvedValueOnce({ rows: [existingCompanyRow] })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({ rows })

    const result = await getCompanyInvoicesForUser(77, 5, 'Customer')

    expect(result).toEqual(rows)
    expect(mockPoolQuery.mock.calls[2]?.[1]).toEqual([77])
  })

  it('allows Admin role to read company billing records without canUserManageCompany query', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [existingCompanyRow] }) // findCompanyById
      .mockResolvedValueOnce({ rows: [] }) // listInvoicesByCompanyId

    const result = await getCompanyInvoicesForUser(77, 1, 'Admin')

    expect(result).toEqual([])
    expect(mockPoolQuery).toHaveBeenCalledTimes(2)
  })
})