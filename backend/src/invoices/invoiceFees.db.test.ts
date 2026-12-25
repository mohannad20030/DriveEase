import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const
const SARA = { id: 2, role: 'Customer', accountStatus: 'Active' } as const

const KIA = { id: 1, dailyPrice: 50, weeklyPrice: 300, monthlyPrice: 1000 }
const BMW = { id: 2, dailyPrice: 200 }
const DELIVERY_FEE = 25

const START = '2090-01-01T08:00:00.000Z'
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

interface Rental {
  carId: number
  days: number
  delivery?: boolean
}

function toBookingItem({ carId, days, delivery = false }: Rental) {
  const endDate = new Date(new Date(START).getTime() + days * DAY_IN_MILLISECONDS)
  return {
    carId,
    startDate: START,
    endDate: endDate.toISOString(),
    pickupType: delivery ? 'Delivery' : 'Office',
    deliveryAddress: delivery ? 'Main street 5, Saida' : undefined,
    driverUserIds: [SARA.id],
  }
}

describe.skipIf(!testDatabaseUrl)('invoice totals, from booking to invoice', () => {
  let app: Express
  let pool: Pool

  async function bookAndApprove(rentals: Rental[]): Promise<number> {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
      .send({ items: rentals.map(toBookingItem) })
    expect(res.status).toBe(201)

    const bookingId = res.body.id
    await pool.query("UPDATE bookings SET booking_status = 'Approved' WHERE id = $1", [bookingId])
    await pool.query("UPDATE booking_items SET item_status = 'Approved' WHERE booking_id = $1", [bookingId])
    return bookingId
  }

  async function getInvoiceTotal(bookingId: number): Promise<number> {
    const res = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ bookingId })
    expect(res.status).toBe(201)
    return res.body.totalAmount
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
      VALUES ('Admin', 'Admin', 'Active'), ('Sara Haddad', 'Customer', 'Active');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (2, 'Individual');
      INSERT INTO user_documents (user_id, document_type, document_side, verification_status, expiry_date)
      VALUES
        (2, 'Passport', NULL, 'Approved', NULL),
        (2, 'Driving License', 'Front', 'Approved', '2999-01-01'),
        (2, 'Driving License', 'Back', 'Approved', '2999-01-01');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, weekly_price, monthly_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 300, 1000, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, NULL, NULL, 'Automatic', 'Petrol', 4, 2);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it.each([
    {
      name: 'charges the daily price, with no fee for office pickup',
      rentals: [{ carId: KIA.id, days: 2 }],
      total: 2 * KIA.dailyPrice,
    },
    {
      name: 'adds the delivery fee once',
      rentals: [{ carId: KIA.id, days: 2, delivery: true }],
      total: 2 * KIA.dailyPrice + DELIVERY_FEE,
    },
    {
      name: 'uses the cheaper weekly price',
      rentals: [{ carId: KIA.id, days: 9 }],
      total: KIA.weeklyPrice + 2 * KIA.dailyPrice,
    },
    {
      name: 'uses the cheaper monthly price',
      rentals: [{ carId: KIA.id, days: 31, delivery: true }],
      total: KIA.monthlyPrice + KIA.dailyPrice + DELIVERY_FEE,
    },
    {
      name: 'charges delivery only for the car that is delivered',
      rentals: [{ carId: KIA.id, days: 2 }, { carId: BMW.id, days: 1, delivery: true }],
      total: 2 * KIA.dailyPrice + BMW.dailyPrice + DELIVERY_FEE,
    },
    {
      name: 'charges delivery for each delivered car',
      rentals: [{ carId: KIA.id, days: 1, delivery: true }, { carId: BMW.id, days: 1, delivery: true }],
      total: KIA.dailyPrice + BMW.dailyPrice + 2 * DELIVERY_FEE,
    },
  ])('$name', async ({ rentals, total }) => {
    const bookingId = await bookAndApprove(rentals)

    expect(await getInvoiceTotal(bookingId)).toBe(total)
  })

  it('keeps the price from the booking when the car becomes more expensive later', async () => {
    const bookingId = await bookAndApprove([{ carId: KIA.id, days: 2 }])
    await pool.query('UPDATE cars SET daily_price = 500')

    expect(await getInvoiceTotal(bookingId)).toBe(2 * KIA.dailyPrice)
  })

  it('has the same total that the customer saw on the booking', async () => {
    const bookingId = await bookAndApprove([
      { carId: KIA.id, days: 9, delivery: true },
      { carId: BMW.id, days: 3 },
    ])
    const booking = await pool.query('SELECT total_amount::float AS total FROM bookings WHERE id = $1', [bookingId])

    expect(await getInvoiceTotal(bookingId)).toBe(booking.rows[0].total)
  })
})
