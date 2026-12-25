import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const SARA = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const OMAR = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const KIA_ID = 1
const ONE_HOUR = 60 * 60 * 1000

type TestUser = typeof SARA | typeof OMAR

describe.skipIf(!testDatabaseUrl)('my bookings with a real database', () => {
  let app: Express
  let pool: Pool

  function book(user: TestUser, startDate: string, endDate: string) {
    const item = {
      carId: KIA_ID,
      startDate,
      endDate,
      pickupType: 'Delivery',
      deliveryAddress: 'Main street 5, Saida',
      driverUserIds: [user.id],
    }
    return request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send({ items: [item] })
  }

  async function getMyBookings(user: TestUser, filters = {}) {
    const res = await request(app)
      .get('/api/bookings/me')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
    expect(res.status).toBe(200)
    return res.body.data
  }

  function cancel(user: TestUser, bookingId: number) {
    return request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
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
      VALUES ('Sara Haddad', 'Customer', 'Active'), ('Omar Saad', 'Customer', 'Active');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (1, 'Individual'), (2, 'Individual');
      INSERT INTO user_documents (user_id, document_type, document_side, verification_status, expiry_date)
      VALUES
        (1, 'Passport', NULL, 'Approved', NULL),
        (1, 'Driving License', 'Front', 'Approved', '2999-01-01'),
        (1, 'Driving License', 'Back', 'Approved', '2999-01-01'),
        (2, 'Passport', NULL, 'Approved', NULL),
        (2, 'Driving License', 'Front', 'Approved', '2999-01-01'),
        (2, 'Driving License', 'Back', 'Approved', '2999-01-01');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5);
      INSERT INTO car_images (car_id, image_url, is_primary) VALUES (1, '/front.jpg', true);
    `)
    const res = await book(SARA, '2090-01-01T08:00:00.000Z', '2090-01-02T08:00:00.000Z')
    expect(res.status).toBe(201)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('shows the name, photo and delivery of each car', async () => {
    const [booking] = await getMyBookings(SARA)

    expect(booking.items[0]).toMatchObject({
      carName: 'Kia Rio',
      carImage: '/front.jpg',
      location: { pickupType: 'Delivery' },
    })
  })

  it('holds the cars for 24 hours', async () => {
    const [booking] = await getMyBookings(SARA)
    const holdTime = new Date(booking.holdExpiresAt).getTime() - new Date(booking.createdAt).getTime()

    expect(holdTime).toBe(24 * ONE_HOUR)
  })

  it('returns the cancelled booking', async () => {
    const res = await cancel(SARA, 1)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: 1, bookingStatus: 'Cancelled', items: [{ itemStatus: 'Cancelled' }] })
  })

  it('filters by status', async () => {
    await book(SARA, '2090-02-01T08:00:00.000Z', '2090-02-02T08:00:00.000Z')
    await cancel(SARA, 1)

    expect(await getMyBookings(SARA)).toHaveLength(2)
    expect(await getMyBookings(SARA, { status: 'Cancelled' })).toMatchObject([{ id: 1 }])
    expect(await getMyBookings(SARA, { status: 'Rejected' })).toEqual([])
  })

  it('never shows the bookings of another customer', async () => {
    expect(await getMyBookings(OMAR)).toEqual([])
    expect(await getMyBookings(OMAR, { status: 'Pending' })).toEqual([])
    expect((await cancel(OMAR, 1)).status).toBe(404)
  })

  it('refuses dates in the past', async () => {
    const res = await book(SARA, '2020-01-01T08:00:00.000Z', '2020-01-02T08:00:00.000Z')

    expect(res.status).toBe(400)
  })
})
