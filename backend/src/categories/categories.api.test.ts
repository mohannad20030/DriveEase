/**
 * Tests for /api/categories without a database: the public list, the admin
 * lock, validation, duplicate names and deleting categories that cars use.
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

vi.mock('./categoryRepository.js', () => ({
  findAllCategories: vi.fn(),
  findCategoryByName: vi.fn(),
  insertCategory: vi.fn(),
  updateCategoryById: vi.fn(),
  isCategoryUsedByCars: vi.fn(),
  deleteCategoryById: vi.fn(),
}))

import { app } from '../app.js'
import * as repository from './categoryRepository.js'
import * as authRepository from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'

const repo = vi.mocked(repository)
const SUV = { id: 5, name: 'SUV', description: 'Spacious cars' }

beforeEach(() => {
  vi.resetAllMocks()
  authRepo.findAuthUserById.mockImplementation(findTestUser)
  repo.findAllCategories.mockResolvedValue([SUV])
  repo.findCategoryByName.mockResolvedValue(null)
  repo.insertCategory.mockImplementation(async (input) => ({ id: 9, ...input }))
  repo.updateCategoryById.mockImplementation(async (id, input) => ({ id, ...input }))
  repo.isCategoryUsedByCars.mockResolvedValue(false)
  repo.deleteCategoryById.mockResolvedValue(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

process.env.JWT_SECRET = TEST_JWT_SECRET
const authRepo = vi.mocked(authRepository)
const asAdmin = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)
const asCustomer = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

describe('GET /api/categories', () => {
  it('lists the categories for everyone, without logging in', async () => {
    const res = await request(app).get('/api/categories')

    expect(res.status).toBe(200)
    expect(res.body).toEqual([SUV])
  })
})

describe('admin lock on /api/categories', () => {
  it.each([
    ['POST', '/api/categories'],
    ['PUT', '/api/categories/5'],
    ['DELETE', '/api/categories/5'],
  ])('%s %s answers 401 when nobody is logged in as admin', async (method, url) => {
    const res = await request(app)[method.toLowerCase() as 'post' | 'put' | 'delete'](url).send({ name: 'Van' })

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'Please log in to continue.' })
    expect(repo.insertCategory).not.toHaveBeenCalled()
    expect(repo.updateCategoryById).not.toHaveBeenCalled()
    expect(repo.deleteCategoryById).not.toHaveBeenCalled()
  })

  it('refuses a logged-in customer (403)', async () => {
    const res = await asCustomer().post('/api/categories').send({ name: 'Van' })

    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: "You don't have permission to do this." })
    expect(repo.insertCategory).not.toHaveBeenCalled()
  })
})

describe('admin actions on /api/categories', () => {
  describe('POST', () => {
    it('creates a category, trimming the text and storing an empty description as null', async () => {
      const res = await asAdmin().post('/api/categories').send({ name: '  Van ', description: '   ' })

      expect(res.status).toBe(201)
      expect(res.body).toEqual({ id: 9, name: 'Van', description: null })
      expect(repo.insertCategory).toHaveBeenCalledWith({ name: 'Van', description: null })
    })

    it('refuses a name that already exists (409)', async () => {
      repo.findCategoryByName.mockResolvedValue(SUV)

      const res = await asAdmin().post('/api/categories').send({ name: 'suv' })

      expect(res.status).toBe(409)
      expect(res.body.details).toEqual({ name: 'A category with this name already exists.' })
      expect(repo.insertCategory).not.toHaveBeenCalled()
    })

    it('turns a duplicate saved at the same moment into 409', async () => {
      repo.insertCategory.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: '23505' }))

      const res = await asAdmin().post('/api/categories').send({ name: 'Van' })

      expect(res.status).toBe(409)
    })

    it.each([
      [{}, 'Name is required.'],
      [{ name: '   ' }, 'Name is required.'],
      [{ name: 42 }, 'Name is required.'],
      [{ name: 'x'.repeat(101) }, 'Name can be at most 100 characters.'],
    ])('rejects %j with 400', async (body, message) => {
      const res = await asAdmin().post('/api/categories').send(body)

      expect(res.status).toBe(400)
      expect(res.body.details.name).toBe(message)
    })
  })

  describe('PUT', () => {
    it('renames a category', async () => {
      const res = await asAdmin().put('/api/categories/5').send({ name: 'Big SUV', description: 'Large' })

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ id: 5, name: 'Big SUV', description: 'Large' })
    })

    it('allows keeping its own name (changing only the description)', async () => {
      repo.findCategoryByName.mockResolvedValue(SUV)

      const res = await asAdmin().put('/api/categories/5').send({ name: 'SUV', description: 'New text' })

      expect(res.status).toBe(200)
    })

    it("refuses another category's name (409)", async () => {
      repo.findCategoryByName.mockResolvedValue(SUV)

      const res = await asAdmin().put('/api/categories/7').send({ name: 'suv' })

      expect(res.status).toBe(409)
      expect(repo.updateCategoryById).not.toHaveBeenCalled()
    })

    it('answers 404 for a category that does not exist', async () => {
      repo.updateCategoryById.mockResolvedValue(null)

      const res = await asAdmin().put('/api/categories/999').send({ name: 'Van' })

      expect(res.status).toBe(404)
      expect(res.body).toEqual({ error: 'Category not found.' })
    })

    it('rejects an invalid id with 400', async () => {
      const res = await asAdmin().put('/api/categories/abc').send({ name: 'Van' })

      expect(res.status).toBe(400)
      expect(res.body.details).toHaveProperty('id')
    })
  })

  describe('DELETE', () => {
    it('deletes an unused category (204, empty answer)', async () => {
      const res = await asAdmin().delete('/api/categories/9')

      expect(res.status).toBe(204)
      expect(res.text).toBe('')
      expect(repo.deleteCategoryById).toHaveBeenCalledWith(9)
    })

    it('refuses to delete a category that cars still use (409)', async () => {
      repo.isCategoryUsedByCars.mockResolvedValue(true)

      const res = await asAdmin().delete('/api/categories/5')

      expect(res.status).toBe(409)
      expect(res.body).toEqual({ error: 'Cars still use this category. Move them to another category first.' })
      expect(repo.deleteCategoryById).not.toHaveBeenCalled()
    })

    it('turns a car added at the same moment into 409', async () => {
      repo.deleteCategoryById.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }))

      const res = await asAdmin().delete('/api/categories/5')

      expect(res.status).toBe(409)
    })

    it('answers 404 for a category that does not exist', async () => {
      repo.deleteCategoryById.mockResolvedValue(false)

      const res = await asAdmin().delete('/api/categories/999')

      expect(res.status).toBe(404)
    })
  })
})
