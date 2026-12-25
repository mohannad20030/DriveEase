import { describe, it, expect, vi, beforeEach } from 'vitest'
import { HttpError } from '../errors/httpError.js'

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
  createCompanyForUser,
  getCompanyForUser,
  searchCompaniesForUser,
  updateCompanyForUser,
  updateMyCompanyForUser,
} from './companyService.js'

describe('companyService — registration, uniqueness & ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPoolConnect.mockResolvedValue({
      query: mockClientQuery,
      release: mockClientRelease,
    })
  })

  it('registers a company inside a transaction and adds owner as Active member', async () => {
    // 1. findCustomerProfileByUserId
    mockPoolQuery.mockResolvedValueOnce({
      rows: [{ id: 12, userId: 5, customerType: 'Company' }],
    })
    // 2. findCompanyByCustomerProfileId
    mockPoolQuery.mockResolvedValueOnce({ rows: [] })

    // Transaction queries
    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'DriveEase Fleet SARL',
            registrationNumber: 'REG-2026-001',
            address: 'Beirut',
            contactEmail: 'fleet@driveease.example',
            contactPhone: '+96170000000',
          },
        ],
      }) // INSERT INTO companies
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // INSERT INTO company_members
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // COMMIT

    const company = await createCompanyForUser(5, {
      companyName: 'DriveEase Fleet SARL',
      registrationNumber: 'REG-2026-001',
      address: 'Beirut',
      contactEmail: 'fleet@driveease.example',
      contactPhone: '+96170000000',
    })

    expect(company).toEqual({
      id: 77,
      customerProfileId: 12,
      companyName: 'DriveEase Fleet SARL',
      registrationNumber: 'REG-2026-001',
      address: 'Beirut',
      contactEmail: 'fleet@driveease.example',
      contactPhone: '+96170000000',
    })

    const memberInsert = mockClientQuery.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO company_members'),
    )
    expect(memberInsert?.[1]).toEqual([77, 5])
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('rejects non-Company customer profiles on create and update', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [{ id: 3, userId: 9, customerType: 'Individual' }],
    })

    const createErr = await createCompanyForUser(9, {
      companyName: 'Solo Rentals',
    }).catch((err) => err)

    expect(createErr).toBeInstanceOf(HttpError)
    expect(createErr).toMatchObject({ status: 403 })
    expect(mockPoolConnect).not.toHaveBeenCalled()

    mockPoolQuery.mockResolvedValueOnce({
      rows: [{ id: 3, userId: 9, customerType: 'Individual' }],
    })

    const updateErr = await updateCompanyForUser(77, 9, {
      companyName: 'Renamed Rentals',
    }).catch((err) => err)

    expect(updateErr).toBeInstanceOf(HttpError)
    expect(updateErr).toMatchObject({ status: 403 })
  })

  it('enforces unique company per customer_profile_id', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 12, userId: 5, customerType: 'Company' }] })
      .mockResolvedValueOnce({ rows: [{ id: 77, customerProfileId: 12 }] })

    const err = await createCompanyForUser(5, {
      companyName: 'Second Company',
    }).catch((e) => e)

    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 409 })
    expect(mockPoolConnect).not.toHaveBeenCalled()
  })

  it('rolls back and maps PostgreSQL 23505 registration_number conflicts to 409', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 12, userId: 5, customerType: 'Company' }] })
      .mockResolvedValueOnce({ rows: [] })

    const pgUniqueErr = Object.assign(new Error('duplicate key value'), {
      code: '23505',
      constraint: 'companies_registration_number_key',
    })

    mockClientQuery
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // BEGIN
      .mockRejectedValueOnce(pgUniqueErr) // INSERT fails
      .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // ROLLBACK

    const err = await createCompanyForUser(5, {
      companyName: 'Duplicate Reg Co',
      registrationNumber: 'REG-2026-001',
    }).catch((e) => e)

    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 409 })
    expect(mockClientQuery).toHaveBeenCalledWith('ROLLBACK')
    expect(mockClientRelease).toHaveBeenCalledTimes(1)
  })

  it('blocks updates when user is neither owner nor Active company member', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 20, userId: 88, customerType: 'Company' }] }) // caller profile
      .mockResolvedValueOnce({
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'DriveEase Fleet SARL',
            registrationNumber: 'REG-2026-001',
            address: null,
            contactEmail: null,
            contactPhone: null,
          },
        ],
      }) // findCompanyById
      .mockResolvedValueOnce({ rows: [{ allowed: false }] }) // canUserManageCompany

    const err = await updateCompanyForUser(77, 88, {
      companyName: 'Unauthorized Edit',
    }).catch((e) => e)

    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 403 })
  })

  it('allows updates for an Active company member and returns 404 for missing company', async () => {
    // Missing company
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 20, userId: 88, customerType: 'Company' }] })
      .mockResolvedValueOnce({ rows: [] })

    const missingErr = await updateCompanyForUser(999, 88, {
      companyName: 'Ghost Co',
    }).catch((e) => e)

    expect(missingErr).toBeInstanceOf(HttpError)
    expect(missingErr).toMatchObject({ status: 404 })

    // Authorized member update
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 20, userId: 88, customerType: 'Company' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'Old Name',
            registrationNumber: 'REG-2026-001',
            address: null,
            contactEmail: null,
            contactPhone: null,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ allowed: true }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'New Name',
            registrationNumber: 'REG-2026-001',
            address: 'Sidon',
            contactEmail: null,
            contactPhone: null,
          },
        ],
      })

    const updated = await updateCompanyForUser(77, 88, {
      companyName: 'New Name',
      address: 'Sidon',
    })

    expect(updated.companyName).toBe('New Name')
    expect(updated.address).toBe('Sidon')
  })

  it('returns the owned company for getCompanyForUser', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 12, userId: 5, customerType: 'Company' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'DriveEase Fleet SARL',
            registrationNumber: 'REG-2026-001',
            address: 'Beirut',
            contactEmail: 'fleet@driveease.example',
            contactPhone: '+96170000000',
          },
        ],
      })

    const company = await getCompanyForUser(5)
    expect(company?.id).toBe(77)
    expect(company?.companyName).toBe('DriveEase Fleet SARL')
  })

  it('falls back to active company membership for getCompanyForUser when user does not own a company', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 20, userId: 88, customerType: 'Company' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 77,
            customerProfileId: 12,
            companyName: 'DriveEase Fleet SARL',
            registrationNumber: 'REG-2026-001',
            address: null,
            contactEmail: null,
            contactPhone: null,
          },
        ],
      })

    const company = await getCompanyForUser(88)
    expect(company?.id).toBe(77)
  })

  it('returns 404 from updateMyCompanyForUser when caller has no company', async () => {
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ id: 20, userId: 88, customerType: 'Company' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })

    const err = await updateMyCompanyForUser(88, { companyName: 'Ghost Co' }).catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 404 })
  })

  it('returns empty array for blank search and queries matching companies otherwise', async () => {
    const empty = await searchCompaniesForUser('')
    expect(empty).toEqual([])
    expect(mockPoolQuery).not.toHaveBeenCalled()

    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 77,
          customerProfileId: 12,
          companyName: 'DriveEase Fleet SARL',
          registrationNumber: 'REG-2026-001',
          address: 'Beirut',
          contactEmail: null,
          contactPhone: null,
        },
      ],
    })

    const results = await searchCompaniesForUser('DriveEase')
    expect(results).toHaveLength(1)
    expect(results[0].companyName).toBe('DriveEase Fleet SARL')
  })
})