/**
 * Tests for /api/features without a database: the public list, the admin
 * lock, validation, duplicate names and deleting.
 */
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
  findPublicUserById: vi.fn(),
  createCustomerWithProfile: vi.fn(),
  createPasswordResetToken: vi.fn(),
  consumeResetTokenAndUpdatePassword: vi.fn(),
}))

vi.mock('./featureRepository.js', () => ({
  findAllFeatures: vi.fn(),
  findFeatureByName: vi.fn(),
  insertFeature: vi.fn(),
  updateFeatureById: vi.fn(),
  deleteFeatureById: vi.fn(),
}))

import { app } from '../app.js'
import * as repository from './featureRepository.js'
import * as authRepository from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'

const repo = vi.mocked(repository)

process.env.JWT_SECRET = TEST_JWT_SECRET
const authRepo = vi.mocked(authRepository)
const asAdmin = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)
const asCustomer = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
const GPS = { id: 1, name: 'GPS', description: null }

beforeEach(() => {
  vi.resetAllMocks()
  authRepo.findAuthUserById.mockImplementation(findTestUser)
  repo.findAllFeatures.mockResolvedValue([GPS])
  repo.findFeatureByName.mockResolvedValue(null)
  repo.insertFeature.mockImplementation(async (input) => ({ id: 8, ...input }))
  repo.updateFeatureById.mockImplementation(async (id, input) => ({ id, ...input }))
  repo.deleteFeatureById.mockResolvedValue(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

it('lists the features for everyone, without logging in', async () => {
  const res = await request(app).get('/api/features')

  expect(res.status).toBe(200)
  expect(res.body).toEqual([GPS])
})

it.each([
  ['POST', '/api/features'],
  ['PUT', '/api/features/1'],
  ['DELETE', '/api/features/1'],
])('%s %s answers 401 when nobody is logged in as admin', async (method, url) => {
  const res = await request(app)[method.toLowerCase() as 'post' | 'put' | 'delete'](url).send({ name: 'Sunroof' })

  expect(res.status).toBe(401)
  expect(repo.insertFeature).not.toHaveBeenCalled()
  expect(repo.deleteFeatureById).not.toHaveBeenCalled()
})

it('refuses a logged-in customer (403)', async () => {
  const res = await asCustomer().delete('/api/features/1')

  expect(res.status).toBe(403)
  expect(repo.deleteFeatureById).not.toHaveBeenCalled()
})

describe('as admin', () => {
  it('creates a feature', async () => {
    const res = await asAdmin().post('/api/features').send({ name: ' Sunroof ', description: 'Glass roof' })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ id: 8, name: 'Sunroof', description: 'Glass roof' })
  })

  it('refuses a name that already exists, ignoring capital letters (409)', async () => {
    repo.findFeatureByName.mockResolvedValue(GPS)

    const res = await asAdmin().post('/api/features').send({ name: 'gps' })

    expect(res.status).toBe(409)
    expect(res.body.details).toEqual({ name: 'A feature with this name already exists.' })
  })

  it('rejects an empty name with 400', async () => {
    const res = await asAdmin().post('/api/features').send({ name: '' })

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ name: 'Name is required.' })
  })

  it('renames a feature, and answers 404 for one that does not exist', async () => {
    expect((await asAdmin().put('/api/features/1').send({ name: 'Navigation' })).status).toBe(200)

    repo.updateFeatureById.mockResolvedValue(null)
    expect((await asAdmin().put('/api/features/999').send({ name: 'X' })).status).toBe(404)
  })

  it('deletes a feature even when cars have it (they lose it), and answers 404 for a missing one', async () => {
    expect((await asAdmin().delete('/api/features/1')).status).toBe(204)
    expect(repo.deleteFeatureById).toHaveBeenCalledWith(1)

    repo.deleteFeatureById.mockResolvedValue(false)
    expect((await asAdmin().delete('/api/features/999')).status).toBe(404)
  })
})
