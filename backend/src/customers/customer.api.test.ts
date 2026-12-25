import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
}))
vi.mock('../verification/userDocumentRepository.js', () => ({ findUserDocumentsByUserId: vi.fn() }))
vi.mock('../verification/companyDocumentRepository.js', () => ({ findCompanyDocumentsByCompanyId: vi.fn() }))
vi.mock('./customerRepository.js', () => ({
  findCustomers: vi.fn(),
  findCustomerById: vi.fn(),
  findBookingsOfCustomer: vi.fn(),
  updateCustomerStatus: vi.fn(),
}))

import { app } from '../app.js'
import { findAuthUserById } from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, makeUser, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'
import { findCompanyDocumentsByCompanyId } from '../verification/companyDocumentRepository.js'
import { findUserDocumentsByUserId } from '../verification/userDocumentRepository.js'
import * as customerRepository from './customerRepository.js'

process.env.JWT_SECRET = TEST_JWT_SECRET
const customers = vi.mocked(customerRepository)

const sara = makeUser({ id: 7, fullName: 'Sara Haddad' })

function asAdmin() {
  return request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)
}

function asCustomer() {
  return request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(findAuthUserById).mockImplementation(findTestUser)
  customers.findCustomerById.mockResolvedValue(sara)
  customers.findBookingsOfCustomer.mockResolvedValue([])
  vi.mocked(findUserDocumentsByUserId).mockResolvedValue([])
  vi.mocked(findCompanyDocumentsByCompanyId).mockResolvedValue([])
})

describe('only admins can manage customers', () => {
  it.each([
    { name: 'list', method: 'get', url: '/api/users' },
    { name: 'details', method: 'get', url: '/api/users/7' },
    { name: 'change status', method: 'patch', url: '/api/users/7/status' },
  ] as const)('$name: 401 for a visitor and 403 for a customer', async ({ method, url }) => {
    expect((await request(app)[method](url)).status).toBe(401)
    expect((await asCustomer()[method](url)).status).toBe(403)
  })
})

describe('GET /api/users', () => {
  it('returns one page, using the filters', async () => {
    customers.findCustomers.mockResolvedValue({ rows: [sara], total: 11 })

    const res = await asAdmin()
      .get('/api/users')
      .query({ page: 2, limit: 10, search: 'sara', status: 'Active', customerType: 'Individual', verified: 'no' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ data: [sara], page: 2, limit: 10, total: 11, totalPages: 2 })
    expect(customers.findCustomers).toHaveBeenCalledWith(
      { search: 'sara', status: 'Active', customerType: 'Individual', verified: 'no' },
      10,
      10,
    )
  })

  it.each(['status=Sleeping', 'customerType=Robot', 'verified=maybe'])('refuses %s', async (query) => {
    expect((await asAdmin().get(`/api/users?${query}`)).status).toBe(400)
  })
})

describe('GET /api/users/:id', () => {
  it('returns the customer with documents and bookings', async () => {
    const res = await asAdmin().get('/api/users/7')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ...sara, documents: [], companyDocuments: [], bookings: [] })
    expect(vi.mocked(findCompanyDocumentsByCompanyId)).not.toHaveBeenCalled()
  })

  it("also returns the company's documents for a company manager", async () => {
    customers.findCustomerById.mockResolvedValue(makeUser({ id: 7, customerType: 'Company', companyId: 3 }))

    await asAdmin().get('/api/users/7')

    expect(vi.mocked(findCompanyDocumentsByCompanyId)).toHaveBeenCalledWith(3)
  })

  it('answers 404 for a customer that does not exist, and 400 for a wrong id', async () => {
    customers.findCustomerById.mockResolvedValue(null)

    expect((await asAdmin().get('/api/users/99')).status).toBe(404)
    expect((await asAdmin().get('/api/users/abc')).status).toBe(400)
  })
})

describe('PATCH /api/users/:id/status', () => {
  it('changes the status and remembers which admin did it', async () => {
    customers.updateCustomerStatus.mockResolvedValue(true)
    customers.findCustomerById.mockResolvedValue({ ...sara, accountStatus: 'Suspended' })

    const res = await asAdmin().patch('/api/users/7/status').send({ accountStatus: 'Suspended' })

    expect(res.status).toBe(200)
    expect(res.body.accountStatus).toBe('Suspended')
    expect(customers.updateCustomerStatus).toHaveBeenCalledWith(7, 'Suspended', TEST_ADMIN.id)
  })

  it('refuses an unknown status', async () => {
    const res = await asAdmin().patch('/api/users/7/status').send({ accountStatus: 'Sleeping' })

    expect(res.status).toBe(400)
    expect(customers.updateCustomerStatus).not.toHaveBeenCalled()
  })

  it('answers 404 when the customer does not exist', async () => {
    customers.updateCustomerStatus.mockResolvedValue(false)

    const res = await asAdmin().patch('/api/users/99/status').send({ accountStatus: 'Active' })

    expect(res.status).toBe(404)
  })
})
