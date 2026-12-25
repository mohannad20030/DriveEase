import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const SARA = { id: 1, role: 'Customer', accountStatus: 'Active' } as const

const PASSPORT = ['Passport', null, 'Approved', null]
const LICENSE_FRONT = ['Driving License', 'Front', 'Approved', '2999-01-01']
const LICENSE_BACK = ['Driving License', 'Back', 'Approved', '2999-01-01']

describe.skipIf(!testDatabaseUrl)('the driver list with a real database', () => {
  let app: Express
  let pool: Pool

  async function saveDocuments(documents: (string | null)[][]) {
    for (const [type, side, status, expiryDate] of documents) {
      await pool.query(
        `INSERT INTO user_documents (user_id, document_type, document_side, verification_status, expiry_date)
         VALUES ($1, $2, $3, $4, $5)`,
        [SARA.id, type, side, status, expiryDate],
      )
    }
  }

  async function saraIsShownAsVerified() {
    const res = await request(app)
      .get('/api/companies/me/drivers')
      .set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
    expect(res.status).toBe(200)
    return JSON.stringify(res.body).includes('"isVerified":true')
  }

  async function saraCanBook() {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
      .send({
        items: [
          {
            carId: 1,
            startDate: '2090-01-01T08:00:00.000Z',
            endDate: '2090-01-02T08:00:00.000Z',
            pickupType: 'Office',
            driverUserIds: [SARA.id],
          },
        ],
      })
    return res.status === 201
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
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara Haddad', 'Customer', 'Active');
      INSERT INTO user_credentials (user_id, email, password_hash) VALUES (1, 'sara@example.com', 'hash');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (1, 'Individual');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it.each([
    { name: 'an ID and both sides of the license', documents: [PASSPORT, LICENSE_FRONT, LICENSE_BACK], isVerified: true },
    {
      name: 'everything, plus a new document that is still pending',
      documents: [PASSPORT, LICENSE_FRONT, LICENSE_BACK, ['National ID', 'Front', 'Pending', null]],
      isVerified: true,
    },
    { name: 'only an ID', documents: [PASSPORT], isVerified: false },
    { name: 'only the front of the license', documents: [PASSPORT, LICENSE_FRONT], isVerified: false },
    {
      name: 'a license that has an old expiry date',
      documents: [
        ['Driving License', 'Front', 'Approved', '2020-01-01'],
        ['Driving License', 'Back', 'Approved', '2020-01-01'],
        PASSPORT,
      ],
      isVerified: true,
    },
    { name: 'no documents', documents: [], isVerified: false },
  ])('agrees with the booking for a driver with $name', async ({ documents, isVerified }) => {
    await saveDocuments(documents)

    expect(await saraIsShownAsVerified()).toBe(isVerified)
    expect(await saraCanBook()).toBe(isVerified)
  })
})
