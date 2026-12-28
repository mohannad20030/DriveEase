import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const COMPANY = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const OMAR = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const LEA = { id: 3, role: 'Customer', accountStatus: 'Active' } as const
const OTHER_COMPANY = { id: 4, role: 'Customer', accountStatus: 'Active' } as const
const STRANGER = { id: 5, role: 'Customer', accountStatus: 'Active' } as const

type TestUser = typeof COMPANY | typeof OMAR | typeof LEA | typeof OTHER_COMPANY | typeof STRANGER

describe.skipIf(!testDatabaseUrl)('who can do what in a company', () => {
  let app: Express
  let pool: Pool

  function send(method: 'get' | 'post' | 'put' | 'patch', path: string, user: TestUser, body?: object) {
    return request(app)
      [method](path)
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send(body)
  }

  async function getDriverNames(user: TestUser) {
    const res = await send('get', '/api/companies/me/drivers', user)
    return res.body.drivers.map((driver: { fullName: string }) => driver.fullName)
  }

  function book(user: TestUser, driver: TestUser) {
    const item = {
      carId: 1,
      startDate: '2090-01-01T08:00:00.000Z',
      endDate: '2090-01-02T08:00:00.000Z',
      pickupType: 'Office',
      driverUserIds: [driver.id],
    }
    return send('post', '/api/bookings', user, { items: [item] })
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.JWT_SECRET = TEST_JWT_SECRET
    ;({ pool } = await import('../db/database.js'))
    ;({ app } = await import('../app.js'))
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, role, account_status)
      VALUES
        ('Company Account', 'Customer', 'Active'), ('Omar Saad', 'Customer', 'Active'), ('Lea Khoury', 'Customer', 'Active'),
        ('Other Company', 'Customer', 'Active'), ('Stranger', 'Customer', 'Active');
      INSERT INTO user_credentials (user_id, email, password_hash)
      SELECT id, id || '@example.com', 'hash' FROM users;
      INSERT INTO customer_profiles (user_id, customer_type)
      VALUES (1, 'Company'), (2, 'Individual'), (3, 'Individual'), (4, 'Company'), (5, 'Individual');
      INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Haddad Travel'), (4, 'Other Travel');
      INSERT INTO company_documents (company_id, document_type, verification_status) VALUES (1, 'Registration', 'Approved');
      INSERT INTO company_members (company_id, user_id, membership_status)
      VALUES (1, 1, 'Active'), (1, 2, 'Active'), (1, 3, 'Active'), (1, 4, 'Active'), (1, 5, 'Pending');
      INSERT INTO user_documents (user_id, document_type, document_side, verification_status)
      SELECT users.id, documents.type, documents.side, 'Approved'
      FROM users
      CROSS JOIN (VALUES ('Passport', NULL), ('Driving License', 'Front'), ('Driving License', 'Back')) AS documents (type, side)
      WHERE users.id <> 3;
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('the members', () => {
    it('are shown to the company account', async () => {
      const res = await send('get', '/api/companies/1/members', COMPANY)

      expect(res.status).toBe(200)
      expect(res.body.members).toHaveLength(5)
    })

    it.each([
      { name: 'the list by company', path: '/api/companies/1/members' },
      { name: 'the list of my company', path: '/api/companies/me/members' },
    ])('are hidden from a normal account that joined: $name', async ({ path }) => {
      const res = await send('get', path, OMAR)

      expect(res.status).toBe(403)
      expect(res.text).not.toContain('Lea')
    })

    it.each(['/api/companies/1/members/3', '/api/companies/me/members/3'])(
      'cannot be removed by another member: %s',
      async (path) => {
        const res = await send('patch', path, OMAR, { status: 'Removed' })

        expect(res.status).toBe(403)
      },
    )
  })

  it.each(['bookings', 'payments', 'invoices'])('the company %s are only for the company account', async (records) => {
    expect((await send('get', `/api/companies/1/${records}`, COMPANY)).status).toBe(200)
    expect((await send('get', `/api/companies/1/${records}`, OMAR)).status).toBe(403)
  })

  it('a member cannot change the company information', async () => {
    const res = await send('put', '/api/companies/me', OMAR, { companyName: 'Stolen Travel' })

    expect(res.status).toBe(403)
  })

  describe('the drivers', () => {
    it('of a company are its owner and its active members with a normal account', async () => {
      expect(await getDriverNames(COMPANY)).toEqual(['Company Account', 'Lea Khoury', 'Omar Saad'])
    })

    it('of a normal account is only that person, even after joining a company', async () => {
      expect(await getDriverNames(OMAR)).toEqual(['Omar Saad'])
    })

    it.each([
      { name: 'a verified member', driver: OMAR, status: 201 },
      { name: 'a member who is not verified', driver: LEA, status: 403 },
      { name: 'the company account itself', driver: COMPANY, status: 201 },
      { name: 'another company account', driver: OTHER_COMPANY, status: 403 },
      { name: 'someone who is not accepted yet', driver: STRANGER, status: 403 },
    ])('a company booking with $name answers $status', async ({ driver, status }) => {
      expect((await book(COMPANY, driver)).status).toBe(status)
    })

    it('the company account cannot drive before its own ID and license are approved', async () => {
      await pool.query('DELETE FROM user_documents WHERE user_id = 1')

      const res = await book(COMPANY, COMPANY)

      expect(res.status).toBe(403)
      expect(res.body.error).toContain('needs an approved ID')
      expect((await book(COMPANY, OMAR)).status).toBe(201)
    })

    it('a normal account can book for themself, but not for another member', async () => {
      expect((await book(OMAR, LEA)).status).toBe(403)
      expect((await book(OMAR, OMAR)).status).toBe(201)
    })

    it('a driver sees the company booking, and the other members do not', async () => {
      await book(COMPANY, OMAR)

      expect((await send('get', '/api/bookings/me', OMAR)).body.total).toBe(1)
      expect((await send('get', '/api/bookings/me', LEA)).body.total).toBe(0)
    })
  })

  it('a company account is verified by its company documents', async () => {
    const isVerified = async () => (await send('get', '/api/auth/me', COMPANY)).body.isVerified

    expect(await isVerified()).toBe(true)

    await pool.query("UPDATE company_documents SET verification_status = 'Pending'")
    expect(await isVerified()).toBe(false)
  })
})
