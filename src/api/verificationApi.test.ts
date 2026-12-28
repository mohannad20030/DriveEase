import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from './client'
import { listDocumentOwners } from './verificationApi'

vi.mock('./client', () => ({ apiRequest: vi.fn(), downloadFile: vi.fn(), ApiError: Error }))

const SARA = { kind: 'user', ownerId: 1, companyId: null, ownerName: 'Sara Haddad', ownerEmail: 'sara@example.com' }
const CEDAR = { kind: 'company', ownerId: null, companyId: 1, ownerName: 'Cedar Travel', ownerEmail: 'info@cedar.com' }

const DOCUMENTS = [
  { ...SARA, id: 1, documentType: 'Passport', verificationStatus: 'Approved' },
  { ...CEDAR, id: 1, documentType: 'Tax Certificate', verificationStatus: 'Approved' },
  { ...SARA, id: 2, documentType: 'Driving License', verificationStatus: 'Pending' },
]

describe('listDocumentOwners', () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockResolvedValue({ documents: DOCUMENTS })
  })

  it('makes one row for each owner, with all their files', async () => {
    const result = await listDocumentOwners({})

    expect(result.data.map((owner) => [owner.name, owner.documents.length])).toEqual([
      ['Sara Haddad', 2],
      ['Cedar Travel', 1],
    ])
  })

  it('keeps every file of an owner who has at least one waiting document', async () => {
    const result = await listDocumentOwners({ status: 'Pending' })

    expect(result.total).toBe(1)
    expect(result.data[0].documents.map((document) => document.id)).toEqual([2, 1])
  })

  it.each([
    [{ search: 'CEDAR' }, ['Cedar Travel']],
    [{ kind: 'user' as const }, ['Sara Haddad']],
    [{ search: 'nobody' }, []],
    [{ limit: 1, page: 2 }, ['Cedar Travel']],
  ])('filters with %o', async (query, names) => {
    const result = await listDocumentOwners(query)
    expect(result.data.map((owner) => owner.name)).toEqual(names)
  })
})
