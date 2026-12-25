import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const DELIVERY_ID = 1
const OFFICE_ID = 2
const WAITING_FOR_APPROVAL_ID = 3

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('pickups and deliveries with a real database', () => {
  let app: Express
  let pool: Pool

  async function getIds(filters = {}) {
    const res = await request(app)
      .get('/api/bookings/locations')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body.data.map((delivery: { id: number }) => delivery.id)
  }

  function update(deliveryId: number | string, changes = {}) {
    return request(app)
      .patch(`/api/bookings/locations/${deliveryId}`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ deliveryStatus: 'Pending', scheduledTime: null, deliveryFee: 25, ...changes })
  }

  function updateOffice(changes = {}) {
    return update(OFFICE_ID, { deliveryFee: 0, ...changes })
  }

  function createInvoice() {
    return request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ bookingId: 1 })
  }

  async function getTotals() {
    const result = await pool.query(`
      SELECT
        (SELECT item_total::float FROM booking_items WHERE id = 1) AS item,
        (SELECT total_amount::float FROM bookings WHERE id = 1) AS booking,
        (SELECT total_amount::float FROM invoices WHERE booking_id = 1 AND invoice_status <> 'Cancelled') AS invoice
    `)
    return result.rows[0]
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
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO bookings (user_id, booking_status, total_amount) VALUES (2, 'Approved', 325), (2, 'Pending', 75);
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status, item_total)
      VALUES
        (1, 1, '2090-01-01T08:00Z', '2090-01-03T08:00Z', 50, 'Approved', 125),
        (1, 2, '2090-01-05T22:30Z', '2090-01-06T22:30Z', 200, 'Approved', 200),
        (2, 1, '2090-02-01T08:00Z', '2090-02-02T08:00Z', 50, 'Pending', 75);
      INSERT INTO booking_locations (booking_item_id, pickup_type, pickup_address, delivery_address, delivery_fee)
      VALUES
        (1, 'Delivery', NULL, 'Main street 5, Saida', 25),
        (2, 'Office', 'DriveEase HQ, Beirut', NULL, 0),
        (3, 'Delivery', NULL, 'Main street 5, Saida', 25);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('the list', () => {
    it('shows only approved bookings, with the car, customer and address', async () => {
      const res = await request(app)
        .get('/api/bookings/locations')
        .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)

      expect(res.body.total).toBe(2)
      expect(res.body.data[0]).toMatchObject({
        id: DELIVERY_ID,
        bookingId: 1,
        carName: 'Kia Rio',
        customerName: 'Sara Haddad',
        pickupType: 'Delivery',
        deliveryAddress: 'Main street 5, Saida',
        deliveryStatus: 'Pending',
        scheduledTime: null,
        deliveryFee: 25,
        itemStatus: 'Approved',
        isPaid: false,
      })
    })

    it('filters by type and status', async () => {
      await updateOffice({ deliveryStatus: 'Cancelled' })

      expect(await getIds({ pickupType: 'Delivery' })).toEqual([DELIVERY_ID])
      expect(await getIds({ status: 'Cancelled' })).toEqual([OFFICE_ID])
      expect(await getIds({ pickupType: 'Delivery', status: 'Cancelled' })).toEqual([])
    })

    it('filters by the day in Lebanon, not the day in UTC', async () => {
      expect(await getIds({ date: '2090-01-05' })).toEqual([])
      expect(await getIds({ date: '2090-01-06' })).toEqual([OFFICE_ID])
    })

    it('uses the scheduled day when there is one', async () => {
      await update(DELIVERY_ID, { deliveryStatus: 'Scheduled', scheduledTime: '2089-12-31T10:00:00.000Z' })

      expect(await getIds({ date: '2089-12-31' })).toEqual([DELIVERY_ID])
      expect(await getIds({ date: '2090-01-01' })).toEqual([])
    })

    it('puts finished ones last', async () => {
      await pool.query("UPDATE booking_items SET item_status = 'Completed' WHERE id = 1")

      expect(await getIds()).toEqual([OFFICE_ID, DELIVERY_ID])
    })
  })

  describe('the status', () => {
    it('follows a delivery until the car is handed over', async () => {
      const scheduledTime = '2090-01-01T07:30:00.000Z'

      for (const deliveryStatus of ['Scheduled', 'Out for Delivery', 'Cancelled']) {
        const res = await update(DELIVERY_ID, { deliveryStatus, scheduledTime })

        expect(res.status).toBe(200)
        expect(res.body).toMatchObject({ deliveryStatus, scheduledTime })
      }
    })

    it('follows an office pickup until the car is handed over', async () => {
      const scheduledTime = '2090-01-05T23:00:00.000Z'

      for (const deliveryStatus of ['Scheduled', 'Cancelled']) {
        expect((await updateOffice({ deliveryStatus, scheduledTime })).body.deliveryStatus).toBe(deliveryStatus)
      }
    })

    it('refuses a status that does not fit the type', async () => {
      const office = await updateOffice({ deliveryStatus: 'Out for Delivery' })
      const delivery = await update(DELIVERY_ID, { deliveryStatus: 'Picked Up' })

      expect(office.status).toBe(400)
      expect(office.body.error).toBe('"Out for Delivery" cannot be used for an office pickup.')
      expect(delivery.status).toBe(400)
      expect(delivery.body.error).toBe('"Picked Up" cannot be used for a delivery.')
    })

    it.each(['Delivered', 'Returned'])('cannot be set to %s here, because the booking does it', async (deliveryStatus) => {
      expect((await update(DELIVERY_ID, { deliveryStatus })).status).toBe(400)
    })

    it('cannot change after the car is handed over', async () => {
      await pool.query("UPDATE booking_items SET item_status = 'Active' WHERE id = 1")

      expect((await update(DELIVERY_ID, { deliveryStatus: 'Pending' })).status).toBe(409)
    })

    it('needs a time before it can be scheduled', async () => {
      expect((await update(DELIVERY_ID, { deliveryStatus: 'Scheduled' })).status).toBe(400)
    })

    it('answers 404 when the booking is not approved or does not exist', async () => {
      expect((await update(WAITING_FOR_APPROVAL_ID)).status).toBe(404)
      expect((await update(99)).status).toBe(404)
    })
  })

  describe('the delivery fee', () => {
    it('is included in an invoice that is created later', async () => {
      await update(DELIVERY_ID, { deliveryFee: 40.5 })

      expect((await createInvoice()).body.totalAmount).toBe(340.5)
      expect(await getTotals()).toEqual({ item: 140.5, booking: 340.5, invoice: 340.5 })
    })

    it('updates an unpaid invoice that already exists', async () => {
      await createInvoice()

      await update(DELIVERY_ID, { deliveryFee: 40 })
      expect(await getTotals()).toEqual({ item: 140, booking: 340, invoice: 340 })

      await update(DELIVERY_ID, { deliveryFee: 0 })
      expect(await getTotals()).toEqual({ item: 100, booking: 300, invoice: 300 })
    })

    it('does not change the totals when only the status changes', async () => {
      await createInvoice()
      await update(DELIVERY_ID, { deliveryStatus: 'Out for Delivery' })

      expect(await getTotals()).toEqual({ item: 125, booking: 325, invoice: 325 })
    })

    it.each([
      { name: 'invoice', sql: "UPDATE invoices SET invoice_status = 'Paid'" },
      { name: 'payment', sql: "INSERT INTO payments (booking_id, amount, payment_status) VALUES (1, 325, 'Paid')" },
    ])('cannot change after the $name is paid, but the status can', async ({ sql }) => {
      await createInvoice()
      await pool.query(sql)

      expect((await update(DELIVERY_ID, { deliveryFee: 40 })).status).toBe(409)
      expect((await update(DELIVERY_ID, { deliveryStatus: 'Out for Delivery' })).status).toBe(200)
      expect(await getTotals()).toEqual({ item: 125, booking: 325, invoice: 325 })
    })

    it('counts every change once when several admins save at the same time', async () => {
      await Promise.all([30, 40, 50, 60].map((deliveryFee) => update(DELIVERY_ID, { deliveryFee })))

      const result = await pool.query('SELECT delivery_fee::float AS fee FROM booking_locations WHERE id = 1')
      expect((await getTotals()).item).toBe(100 + result.rows[0].fee)
    })

    it('refuses a fee for an office pickup', async () => {
      expect((await updateOffice({ deliveryFee: 10 })).status).toBe(400)
    })

    it.each([-1, 10.555, 1_000_000, '25', null])('refuses the fee %s', async (deliveryFee) => {
      expect((await update(DELIVERY_ID, { deliveryFee })).status).toBe(400)
    })
  })
})
