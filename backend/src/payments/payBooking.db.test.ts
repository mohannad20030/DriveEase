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
const APPROVED_BOOKING_ID = 1

type TestUser = typeof ADMIN | typeof SARA | typeof OMAR

describe.skipIf(!testDatabaseUrl)('paying for a booking with a real database', () => {
  let app: Express
  let pool: Pool

  function pay(paymentMethod: string, { user = SARA as TestUser, bookingId = APPROVED_BOOKING_ID } = {}) {
    return request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send({ bookingId, paymentMethod, transferReference: 'TRF-123456' })
  }

  async function get(path: string, user: TestUser = SARA) {
    const res = await request(app).get(path).set('Authorization', `Bearer ${loginTokenFor(user)}`)
    expect(res.status).toBe(200)
    return res.body
  }

  function changeStatus(paymentId: number, paymentStatus: string) {
    return request(app)
      .patch(`/api/payments/${paymentId}/status`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ paymentStatus })
  }

  async function getInvoiceStatus() {
    const invoices = await get('/api/invoices/me')
    return invoices[0].invoiceStatus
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
      INSERT INTO bookings (user_id, booking_status, total_amount) VALUES (2, 'Approved', 325.50);
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status, item_total)
      VALUES
        (1, 1, '2090-01-01', '2090-01-03', 50, 'Approved', 125.50),
        (1, 2, '2090-01-01', '2090-01-02', 200, 'Approved', 200);
      INSERT INTO booking_locations (booking_item_id, pickup_type, delivery_fee) VALUES (1, 'Delivery', 25);
      INSERT INTO invoices (booking_id, invoice_number, total_amount, invoice_status)
      VALUES (1, 'INV-2090-000001', 325.50, 'Unpaid');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('a card payment is paid at once, and so is the invoice', async () => {
    const res = await pay('Card')

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      bookingId: APPROVED_BOOKING_ID,
      customerName: 'Sara Haddad',
      amount: 325.5,
      paymentMethod: 'Card',
      paymentStatus: 'Paid',
    })
    expect(res.body.transactionReference).toMatch(/^PAY-\d{4}-[0-9A-F]{10}$/)
    expect(await getInvoiceStatus()).toBe('Paid')
    expect(await get(`/api/bookings/${APPROVED_BOOKING_ID}`)).toMatchObject({ isPaid: true, hasPendingPayment: false })
  })

  it.each(['Cash on pickup', 'Bank transfer'])('%s waits until the admin confirms it', async (paymentMethod) => {
    const { body: payment } = await pay(paymentMethod)

    expect(payment.paymentStatus).toBe('Pending')
    expect(await getInvoiceStatus()).toBe('Unpaid')
    expect(await get(`/api/bookings/${APPROVED_BOOKING_ID}`)).toMatchObject({ isPaid: false, hasPendingPayment: true })

    await changeStatus(payment.id, 'Paid')

    expect(await getInvoiceStatus()).toBe('Paid')
  })

  it('saves the reference of a bank transfer, but not of a card payment', async () => {
    const { body: transfer } = await pay('Bank transfer')
    expect(transfer.transactionReference).toBe('TRF-123456')

    await changeStatus(transfer.id, 'Failed')
    const { body: cardPayment } = await pay('Card')
    expect(cardPayment.transactionReference).toMatch(/^PAY-/)
  })

  it.each([undefined, '', 'TRF 1', '<script>alert</script>'])(
    'refuses a bank transfer with the reference %s',
    async (transferReference) => {
      const res = await request(app)
        .post('/api/payments')
        .set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
        .send({ bookingId: APPROVED_BOOKING_ID, paymentMethod: 'Bank transfer', transferReference })

      expect(res.status).toBe(400)
      expect(await get('/api/payments/me')).toEqual([])
    },
  )

  it.each(['Pending', 'Rejected', 'Cancelled', 'Expired', 'Completed'])(
    'a %s booking cannot be paid',
    async (bookingStatus) => {
      await pool.query('UPDATE bookings SET booking_status = $1', [bookingStatus])

      const res = await pay('Card')

      expect(res.status).toBe(409)
      expect(res.body.error).toBe('You can only pay for an approved booking.')
      expect(await get('/api/payments/me')).toEqual([])
    },
  )

  it('a booking cannot be paid twice, even with five clicks at the same time', async () => {
    const responses = await Promise.all([1, 2, 3, 4, 5].map(() => pay('Card')))

    expect(responses.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409])
    expect(await get('/api/payments/me')).toHaveLength(1)
  })

  it('explains why a second payment is refused', async () => {
    const { body: payment } = await pay('Cash on pickup')
    expect((await pay('Card')).body.error).toBe('Your payment is already waiting for our confirmation.')

    await changeStatus(payment.id, 'Paid')
    expect((await pay('Card')).body.error).toBe('This booking is already paid.')
  })

  it('refuses a booking that the admin already marked as paid on the invoice', async () => {
    await pool.query("UPDATE invoices SET invoice_status = 'Paid'")

    expect((await pay('Card')).status).toBe(409)
  })

  it('can be tried again after a failed payment', async () => {
    const { body: failedPayment } = await pay('Bank transfer')
    await changeStatus(failedPayment.id, 'Failed')

    expect((await pay('Card')).status).toBe(201)

    const res = await changeStatus(failedPayment.id, 'Paid')
    expect(res.status).toBe(409)
    expect(res.body.error).toBe('This booking already has another payment.')
  })

  it('a refund makes the invoice unpaid again', async () => {
    const { body: payment } = await pay('Card')

    expect((await changeStatus(payment.id, 'Refunded')).status).toBe(200)
    expect(await getInvoiceStatus()).toBe('Unpaid')
  })

  it('a waiting payment follows a new delivery fee', async () => {
    await pay('Cash on pickup')

    const res = await request(app)
      .patch('/api/bookings/locations/1')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ deliveryStatus: 'Pending', scheduledTime: null, deliveryFee: 40 })

    expect(res.status).toBe(200)
    expect((await get('/api/payments/me'))[0].amount).toBe(340.5)
  })

  it('nobody can pay for the booking of someone else', async () => {
    expect((await pay('Card', { user: OMAR })).status).toBe(404)
    expect((await pay('Card', { user: ADMIN })).status).toBe(403)
  })

  it('answers 404 for a missing booking and 400 for a wrong payment method', async () => {
    expect((await pay('Card', { bookingId: 99 })).status).toBe(404)
    expect((await pay('Gold coins')).status).toBe(400)
  })

  it('ignores an amount sent by the customer', async () => {
    const res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
      .send({ bookingId: APPROVED_BOOKING_ID, paymentMethod: 'Card', amount: 1 })

    expect(res.body.amount).toBe(325.5)
  })

  it('shows customers only their own payments', async () => {
    await pay('Card')

    expect(await get('/api/payments/me')).toHaveLength(1)
    expect(await get('/api/payments/me', OMAR)).toEqual([])
  })

  it('lists approved bookings to pay, until they are paid', async () => {
    expect(await get('/api/payments/me/to-pay')).toMatchObject([
      { bookingId: APPROVED_BOOKING_ID, cars: 'Kia Rio, BMW M4', totalAmount: 325.5 },
    ])
    expect(await get('/api/payments/me/to-pay', OMAR)).toEqual([])

    await pay('Cash on pickup')

    expect(await get('/api/payments/me/to-pay')).toEqual([])
  })

  it('refuses a visitor who is not logged in', async () => {
    expect((await request(app).post('/api/payments').send({})).status).toBe(401)
    expect((await request(app).get('/api/payments/me')).status).toBe(401)
    expect((await request(app).get('/api/payments/me/to-pay')).status).toBe(401)
  })
})
