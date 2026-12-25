import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('the report numbers with a real database', () => {
  let app: Express
  let pool: Pool

  async function getSummary() {
    const res = await request(app)
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body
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
    await pool.query('TRUNCATE users, cars, categories RESTART IDENTITY CASCADE')
    await pool.query("INSERT INTO users (full_name, role, account_status) VALUES ('Admin', 'Admin', 'Active')")
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('shows zeros for an empty website', async () => {
    const summary = await getSummary()

    expect(summary).toMatchObject({
      totalRevenue: 0,
      activeBookings: 0,
      pendingBookings: 0,
      unpaidBookings: 0,
      bookingsToHandOver: 0,
      bookingsToReturn: 0,
      pendingPayments: 0,
      pendingVerifications: 0,
      totalCustomers: 0,
      verifiedCustomers: 0,
      totalCars: 0,
      carsRentedNow: 0,
      carsUnderMaintenance: 0,
      topCars: [],
      categoryShare: [],
    })
    expect(summary.revenueByMonth).toHaveLength(6)
    expect(summary.bookingsByStatus).toHaveLength(6)
  })

  describe('with cars, customers and bookings', () => {
    beforeEach(async () => {
      await pool.query(`
        INSERT INTO users (full_name, role, account_status)
        VALUES ('Sara', 'Customer', 'Active'), ('Omar', 'Customer', 'Active'), ('Lea', 'Customer', 'Active');
        INSERT INTO user_documents (user_id, document_type, document_side, verification_status)
        VALUES
          (2, 'Passport', NULL, 'Approved'), (2, 'Driving License', 'Front', 'Approved'), (2, 'Driving License', 'Back', 'Approved'),
          (3, 'Passport', NULL, 'Pending'), (4, 'Passport', NULL, 'Approved'), (4, 'Driving License', 'Front', 'Approved'), (4, 'Driving License', 'Back', 'Approved');
        INSERT INTO user_credentials (user_id, email, password_hash)
        VALUES (2, 'sara@example.com', 'hash'), (3, 'omar@example.com', 'hash'), (4, 'lea@example.com', 'hash');
        INSERT INTO customer_profiles (user_id, customer_type) VALUES (2, 'Company');
        INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Haddad Travel');
        INSERT INTO company_documents (company_id, document_type, verification_status)
        VALUES (1, 'Registration', 'Pending');

        INSERT INTO categories (name) VALUES ('Economy'), ('Sport');
        INSERT INTO cars (category_id, brand, model, car_status, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
        VALUES
          (1, 'Kia', 'Rio', 'Active', 2024, 'T-1', 'Car', 50, 'Automatic', 'Petrol', 5, 5),
          (1, 'Kia', 'Rio', 'Active', 2024, 'T-2', 'Car', 50, 'Automatic', 'Petrol', 5, 5),
          (2, 'BMW', 'M4', 'Under Maintenance', 2024, 'T-3', 'Car', 200, 'Automatic', 'Petrol', 4, 2),
          (NULL, 'Audi', 'A4', 'Active', 2024, 'T-4', 'Car', 90, 'Automatic', 'Petrol', 5, 5),
          (1, 'Old', 'Car', 'Retired', 1999, 'T-5', 'Car', 10, 'Manual', 'Petrol', 5, 5);
        INSERT INTO maintenance (car_id, start_date, end_date, maintenance_status)
        VALUES (4, NOW(), NOW() + INTERVAL '1 day', 'In Progress'), (1, NOW() + INTERVAL '9 days', NOW() + INTERVAL '10 days', 'Scheduled');

        INSERT INTO bookings (user_id, booking_status)
        VALUES (2, 'Approved'), (2, 'Pending'), (3, 'Completed'), (3, 'Rejected'), (3, 'Approved');
        INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status, item_total)
        VALUES
          (1, 1, NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 day', 50, 'Active', 100),
          (5, 2, '2090-01-01', '2090-01-02', 50, 'Approved', 50),
          (3, 3, '2020-01-01', '2020-01-03', 200, 'Completed', 400),
          (4, 3, '2020-02-01', '2020-02-03', 200, 'Rejected', 400);
        INSERT INTO payments (booking_id, amount, payment_status, created_at)
        VALUES
          (1, 100.50, 'Paid', NOW()),
          (3, 400, 'Paid', NOW() - INTERVAL '2 years'),
          (5, 50, 'Pending', NOW()),
          (5, 70, 'Failed', NOW()),
          (5, 80, 'Refunded', NOW());
      `)
    })

    it('counts bookings, customers and documents', async () => {
      const summary = await getSummary()

      expect(summary).toMatchObject({
        activeBookings: 2,
        pendingBookings: 1,
        unpaidBookings: 1,
        bookingsToHandOver: 0,
        bookingsToReturn: 1,
        pendingPayments: 1,
        pendingVerifications: 2,
        totalCustomers: 3,
        verifiedCustomers: 1,
      })
      expect(summary.bookingsByStatus).toEqual([
        { status: 'Pending', count: 1 },
        { status: 'Approved', count: 2 },
        { status: 'Completed', count: 1 },
        { status: 'Rejected', count: 1 },
        { status: 'Cancelled', count: 0 },
        { status: 'Expired', count: 0 },
      ])
    })

    it('counts the fleet without retired cars', async () => {
      const summary = await getSummary()

      expect(summary).toMatchObject({ totalCars: 4, carsRentedNow: 1, carsUnderMaintenance: 2 })
      expect(summary.categoryShare).toEqual([
        { category: 'Economy', count: 2 },
        { category: 'No category', count: 1 },
        { category: 'Sport', count: 1 },
      ])
    })

    it('adds up only paid payments, and shows this month last', async () => {
      const summary = await getSummary()
      const amounts = summary.revenueByMonth.map((month: { amount: number }) => month.amount)

      expect(summary.totalRevenue).toBe(500.5)
      expect(amounts).toEqual([0, 0, 0, 0, 0, 100.5])
    })

    it('ranks cars by rentals and ignores rejected ones', async () => {
      expect((await getSummary()).topCars).toEqual([
        { carName: 'Kia Rio', bookings: 2, revenue: 150 },
        { carName: 'BMW M4', bookings: 1, revenue: 400 },
      ])
    })
  })
})
