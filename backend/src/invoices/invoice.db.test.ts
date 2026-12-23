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
const OMAR = { id: 3, role: 'Customer', accountStatus: 'Active' } as const
const SARA_BOOKING_ID = 1

describe.skipIf(!testDatabaseUrl)('invoices with a real database', () => {
  let app: Express
  let pool: Pool

  function createInvoice(bookingId: unknown = SARA_BOOKING_ID) {
    return request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ bookingId })
  }

  function getInvoicesOf(user: typeof SARA | typeof OMAR) {
    return request(app).get('/api/invoices/me').set('Authorization', `Bearer ${loginTokenFor(user)}`)
  }

  function setBookingStatus(status: string) {
    return pool.query('UPDATE bookings SET booking_status = $1 WHERE id = $2', [status, SARA_BOOKING_ID])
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
      VALUES ('Admin', 'Admin', 'Active'), ('Sara Haddad', 'Customer', 'Active'), ('Omar Saad', 'Customer', 'Active');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO bookings (user_id, booking_status) VALUES (2, 'Approved');
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status, item_total)
      VALUES
        (1, 1, '2090-01-01', '2090-01-03', 50, 'Approved', 100),
        (1, 2, '2090-01-01', '2090-01-02', 200, 'Approved', 225.50);
      INSERT INTO booking_locations (booking_item_id, pickup_type, delivery_fee) VALUES (1, 'Office', 0), (2, 'Delivery', 25);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('creates an unpaid invoice with a number and the total of all cars', async () => {
    const res = await createInvoice()

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      bookingId: SARA_BOOKING_ID,
      customerName: 'Sara Haddad',
      totalAmount: 325.5,
      invoiceStatus: 'Unpaid',
    })
    expect(res.body.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/)
  })

  it('does not charge for a rejected car', async () => {
    await pool.query("UPDATE booking_items SET item_status = 'Rejected' WHERE car_id = 2")

    expect((await createInvoice()).body.totalAmount).toBe(100)
  })

  it.each(['Pending', 'Rejected', 'Cancelled', 'Expired'])('refuses a %s booking', async (bookingStatus) => {
    await setBookingStatus(bookingStatus)

    const res = await createInvoice()

    expect(res.status).toBe(409)
    expect(res.body.error).toBe('Only an approved booking can have an invoice.')
  })

  it('creates only one invoice, even when asked five times at once', async () => {
    const responses = await Promise.all([1, 2, 3, 4, 5].map(() => createInvoice()))

    const statuses = responses.map((res) => res.status).sort()
    expect(statuses).toEqual([201, 409, 409, 409, 409])
    expect((await getInvoicesOf(SARA)).body).toHaveLength(1)
  })

  it('can create a new invoice, with a new number, after the old one is cancelled', async () => {
    const oldInvoice = await createInvoice()
    await pool.query("UPDATE invoices SET invoice_status = 'Cancelled'")

    const newInvoice = await createInvoice()

    expect(newInvoice.status).toBe(201)
    expect(newInvoice.body.invoiceNumber).not.toBe(oldInvoice.body.invoiceNumber)
  })

  it('answers 404 for a missing booking and 400 for a wrong id', async () => {
    expect((await createInvoice(99)).status).toBe(404)
    expect((await createInvoice('one')).status).toBe(400)
  })

  it('shows customers only their own invoices', async () => {
    await createInvoice()

    const saraInvoices = await getInvoicesOf(SARA)
    const omarInvoices = await getInvoicesOf(OMAR)

    expect(saraInvoices.body).toMatchObject([{ bookingId: SARA_BOOKING_ID, totalAmount: 325.5 }])
    expect(omarInvoices.body).toEqual([])
  })

  it('refuses a visitor who is not logged in', async () => {
    expect((await request(app).get('/api/invoices/me')).status).toBe(401)
  })
})
