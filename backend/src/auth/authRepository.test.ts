import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockQuery, mockWithTransaction, mockSaveCredentials, mockNotify, mockClient } = vi.hoisted(() => {
  const query = vi.fn()
  return {
    mockQuery: query,
    mockWithTransaction: vi.fn(),
    mockSaveCredentials: vi.fn(),
    mockNotify: vi.fn(),
    mockClient: { query },
  }
})

vi.mock('../db/database.js', () => ({
  pool: { query: vi.fn() },
  withTransaction: mockWithTransaction,
}))
vi.mock('./credentialsRepository.js', () => ({ saveCredentials: mockSaveCredentials, updatePasswordHash: vi.fn() }))
vi.mock('../notifications/notificationService.js', () => ({ notify: mockNotify }))

import { createCustomerWithProfile } from './authRepository.js'

describe('authRepository registration notification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWithTransaction.mockImplementation((work: (client: typeof mockClient) => Promise<unknown>) => work(mockClient))
    mockSaveCredentials.mockResolvedValue('sara@example.com')
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ id: 7, fullName: 'Sara Haddad', phone: null, role: 'Customer', accountStatus: 'Active', createdAt: '2026-12-24' }] })
      .mockResolvedValueOnce({ rows: [{ id: 12 }] })
      .mockResolvedValueOnce({ rows: [] })
    mockNotify.mockResolvedValue(undefined)
  })

  it('sends the welcome notification to the new customer in the registration transaction', async () => {
    await createCustomerWithProfile({
      fullName: 'Sara Haddad',
      email: 'sara@example.com',
      passwordHash: 'hash',
      customerType: 'Individual',
    })

    expect(mockNotify).toHaveBeenCalledWith(
      7,
      'Welcome to DriveEase',
      'Your customer account has been created.',
      mockClient,
    )
    expect(mockWithTransaction).toHaveBeenCalledTimes(1)
  })
})
