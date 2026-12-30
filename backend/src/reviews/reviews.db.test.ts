import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const SARA = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const RAMI = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const ADMIN = { id: 3, role: 'Admin', accountStatus: 'Active' } as const
type TestUser = typeof SARA | typeof RAMI | typeof ADMIN

const KIA_ID = 1
const SARA_RETURNED = 1
const SARA_STILL_DRIVING = 2
const RAMI_RETURNED = 3

describe.skipIf(!testDatabaseUrl)('car reviews with a real database', () => {
  let app: Express
  let pool: Pool

  function addReview(user: TestUser, review: object) {
    return request(app).post('/api/reviews').set('Authorization', `Bearer ${loginTokenFor(user)}`).send(review)
  }

  function deleteReview(user: TestUser, id: number) {
    return request(app).delete(`/api/reviews/${id}`).set('Authorization', `Bearer ${loginTokenFor(user)}`)
  }

  function getReviews(query = {}) {
    return request(app).get('/api/reviews').query({ carId: KIA_ID, ...query })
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
      VALUES ('Sara Haddad', 'Customer', 'Active'), ('Rami Khoury', 'Customer', 'Active'), ('Admin', 'Admin', 'Active');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO bookings (user_id, booking_status) VALUES (1, 'Completed'), (1, 'Approved'), (2, 'Completed');
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status)
      VALUES
        (1, 1, '2090-01-01', '2090-01-03', 50, 'Completed'),
        (2, 1, '2090-02-01', '2090-02-03', 50, 'Active'),
        (3, 1, '2090-03-01', '2090-03-03', 50, 'Completed');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('saves reviews and shows them to everyone, with a short name', async () => {
    expect((await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5, comment: ' Very clean ' })).status).toBe(201)
    expect((await addReview(RAMI, { bookingItemId: RAMI_RETURNED, rating: 4 })).status).toBe(201)

    const res = await getReviews()
    expect(res.status).toBe(200)
    expect(res.body.total).toBe(2)
    expect(res.body.data).toEqual([
      expect.objectContaining({ customerName: 'Rami K.', rating: 4, comment: null }),
      expect.objectContaining({ customerName: 'Sara H.', rating: 5, comment: 'Very clean' }),
    ])
    expect((await getReviews({ limit: 1, page: 2 })).body.data[0].customerName).toBe('Sara H.')
  })

  it('shows the average rating with the car, and sorts by it', async () => {
    await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5 })
    await addReview(RAMI, { bookingItemId: RAMI_RETURNED, rating: 4 })

    expect((await request(app).get(`/api/cars/${KIA_ID}`)).body).toMatchObject({ averageRating: 4.5, reviewCount: 2 })

    const cars = (await request(app).get('/api/cars?sort=rating')).body.data
    expect(cars).toMatchObject([
      { brand: 'Kia', averageRating: 4.5, reviewCount: 2 },
      { brand: 'BMW', averageRating: null, reviewCount: 0 },
    ])
  })

  it('accepts only one review for every rental', async () => {
    await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5 })
    const res = await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 1 })
    expect(res.status).toBe(409)
    expect(res.body.error).toContain('already reviewed')
  })

  it('refuses a review before the car is returned', async () => {
    expect((await addReview(SARA, { bookingItemId: SARA_STILL_DRIVING, rating: 5 })).status).toBe(409)
  })

  it('refuses a review for the rental of somebody else', async () => {
    expect((await addReview(SARA, { bookingItemId: RAMI_RETURNED, rating: 1 })).status).toBe(404)
    expect((await addReview(SARA, { bookingItemId: 99, rating: 1 })).status).toBe(404)
  })

  it.each([0, 6, 4.5, '5', undefined])('refuses the rating %s', async (rating) => {
    expect((await addReview(SARA, { bookingItemId: SARA_RETURNED, rating })).status).toBe(400)
  })

  it('refuses a comment that is too long, and people who cannot review', async () => {
    const review = { bookingItemId: SARA_RETURNED, rating: 5 }
    expect((await addReview(SARA, { ...review, comment: 'a'.repeat(501) })).status).toBe(400)
    expect((await addReview(ADMIN, review)).status).toBe(403)
    expect((await request(app).post('/api/reviews').send(review)).status).toBe(401)
  })

  it('lets only the writer and the admin delete a review', async () => {
    const saraReview = (await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5 })).body.id
    const ramiReview = (await addReview(RAMI, { bookingItemId: RAMI_RETURNED, rating: 1 })).body.id

    expect((await deleteReview(RAMI, saraReview)).status).toBe(404)
    expect((await deleteReview(SARA, saraReview)).status).toBe(204)
    expect((await deleteReview(ADMIN, ramiReview)).status).toBe(204)
    expect((await deleteReview(ADMIN, ramiReview)).status).toBe(404)
    expect((await getReviews()).body.total).toBe(0)
  })

  it('shows the review inside the booking of the customer', async () => {
    await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5, comment: 'Great' })
    const res = await request(app).get('/api/bookings/1').set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
    expect(res.body.items[0].review).toMatchObject({ rating: 5, comment: 'Great' })
  })

  it('keeps the name "Deleted user" as it is', async () => {
    await addReview(SARA, { bookingItemId: SARA_RETURNED, rating: 5 })
    await pool.query("UPDATE users SET full_name = 'Deleted user', account_status = 'Deactivated' WHERE id = 1")
    expect((await getReviews()).body.data[0].customerName).toBe('Deleted user')
  })
})
