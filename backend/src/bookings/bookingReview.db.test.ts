import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const KIA_ID = 1
const BMW_ID = 2
const KIA_ITEM_ID = 1
const BMW_ITEM_ID = 2

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const

const SARA = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const OMAR = { id: 3, role: 'Customer', accountStatus: 'Active' } as const

type TestUser = typeof ADMIN | typeof SARA | typeof OMAR

function rent(carId: number, startDay: string, endDay: string) {
  return {
    carId,
    startDate: `${startDay}T08:00:00.000Z`,
    endDate: `${endDay}T08:00:00.000Z`,
    pickupType: 'Delivery',
    deliveryAddress: 'Main street 5, Saida',
  }
}

const BOTH_CARS = [rent(KIA_ID, '2090-01-01', '2090-01-03'), rent(BMW_ID, '2090-01-01', '2090-01-02')]

describe.skipIf(!testDatabaseUrl)('reviewing bookings with a real database', () => {
  let app: Express
  let pool: Pool
  let bookingId: number

  function book(user: TestUser, items = BOTH_CARS) {
    return request(app).post('/api/bookings').set('Authorization', `Bearer ${loginTokenFor(user)}`).send({ items: items.map((item) => ({ ...item, driverUserIds: [user.id] })) })
  }

  function getBooking(user: TestUser, id = bookingId) {
    return request(app).get(`/api/bookings/${id}`).set('Authorization', `Bearer ${loginTokenFor(user)}`)
  }

  function review(decision: string, notes?: string, id = bookingId) {
    return request(app)
      .patch(`/api/bookings/${id}/review`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ decision, notes })
  }

  function changeItem(itemId: number, itemStatus: string) {
    return request(app)
      .patch(`/api/bookings/items/${itemId}/status`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ itemStatus })
  }

  async function getIds(filters = {}) {
    const res = await request(app)
      .get('/api/bookings')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body.data.map((booking: { id: number }) => booking.id)
  }

  async function countInvoices() {
    const result = await pool.query('SELECT COUNT(*)::int AS total FROM invoices')
    return result.rows[0].total
  }

  function pay() {
    return pool.query("INSERT INTO payments (booking_id, amount, payment_status) VALUES (1, 350, 'Paid')")
  }

  function getItemStatuses(booking: { items: { itemStatus: string }[] }) {
    return booking.items.map((item) => item.itemStatus)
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
      INSERT INTO user_credentials (user_id, email, password_hash) VALUES (2, 'sara@example.com', 'hash');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (2, 'Individual'), (3, 'Individual');
      INSERT INTO user_documents (user_id, document_type, document_side, verification_status, expiry_date)
      VALUES
        (2, 'Passport', NULL, 'Approved', NULL),
        (2, 'Driving License', 'Front', 'Approved', '2999-01-01'),
        (2, 'Driving License', 'Back', 'Approved', '2999-01-01'),
        (3, 'Passport', NULL, 'Approved', NULL),
        (3, 'Driving License', 'Front', 'Approved', '2999-01-01'),
        (3, 'Driving License', 'Back', 'Approved', '2999-01-01');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO car_images (car_id, image_url, is_primary) VALUES (1, '/side.jpg', false), (1, '/front.jpg', true);
    `)
    const res = await book(SARA)
    expect(res.status).toBe(201)
    bookingId = res.body.id
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('cancelling a booking that is waiting for payment', () => {
    function cancel(user: TestUser = ADMIN, reason: string | undefined = 'You did not pay in time.') {
      return request(app)
        .patch(`/api/bookings/${bookingId}/admin-cancel`)
        .set('Authorization', `Bearer ${loginTokenFor(user)}`)
        .send({ reason })
    }

    it('cancels the cars, the pickups, the payment and the invoice, and tells the customer why', async () => {
      await review('Approved')
      await pool.query("INSERT INTO payments (booking_id, amount, payment_status) VALUES (1, 350, 'Pending')")

      const res = await cancel()

      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({ bookingStatus: 'Cancelled', adminNotes: 'You did not pay in time.', pendingPayment: null })
      expect(getItemStatuses(res.body)).toEqual(['Cancelled', 'Cancelled'])
      expect(res.body.items[0].location.deliveryStatus).toBe('Cancelled')
      expect(await getIds({ step: 'payment' })).toEqual([])

      const { rows } = await pool.query(`
        SELECT
          (SELECT payment_status FROM payments) AS payment,
          (SELECT invoice_status FROM invoices) AS invoice,
          (SELECT message FROM notifications WHERE user_id = 2 AND title = 'Booking cancelled') AS message,
          (SELECT changed_by FROM booking_status_history WHERE new_status = 'Cancelled') AS "changedBy",
          (SELECT COUNT(*)::int FROM activity_logs WHERE action = 'BOOKING_CANCELLED') AS logs`)
      expect(rows[0]).toEqual({
        payment: 'Failed',
        invoice: 'Cancelled',
        message: 'Your booking #1 has been cancelled. Reason: You did not pay in time.',
        changedBy: ADMIN.id,
        logs: 1,
      })
    })

    it('makes the cars free for another customer', async () => {
      await review('Approved')
      expect((await book(OMAR)).status).toBe(409)

      await cancel()
      expect((await book(OMAR)).status).toBe(201)
    })

    it('is not possible before the approval, after the payment, or twice', async () => {
      expect((await cancel()).status).toBe(409)

      await review('Approved')
      expect((await cancel()).status).toBe(200)
      expect((await cancel()).status).toBe(409)
    })

    it('is not possible when the booking is paid', async () => {
      await review('Approved')
      await pay()

      expect((await cancel()).status).toBe(409)
      expect((await getBooking(ADMIN)).body.bookingStatus).toBe('Approved')
    })

    it('needs a reason, and only an admin can do it', async () => {
      await review('Approved')

      expect((await cancel(ADMIN, '  ')).status).toBe(400)
      expect((await cancel(SARA)).status).toBe(403)
    })

    it('does not let the payment or the invoice be opened again', async () => {
      await review('Approved')
      await pool.query("INSERT INTO payments (booking_id, amount, payment_status) VALUES (1, 350, 'Pending')")
      await cancel()

      const { changePaymentStatus } = await import('../payments/paymentService.js')
      const { changeInvoiceStatus } = await import('../invoices/invoiceService.js')
      await expect(changePaymentStatus(1, 'Paid')).rejects.toMatchObject({ status: 409 })
      await expect(changeInvoiceStatus(1, 'Paid')).rejects.toMatchObject({ status: 409 })
    })
  })

  describe('a new request', () => {
    it('stays pending until an admin decides', async () => {
      const { body } = await getBooking(ADMIN)

      expect(body).toMatchObject({ bookingStatus: 'Pending', reviewedBy: null, reviewedAt: null, isPaid: false })
      expect(getItemStatuses(body)).toEqual(['Pending', 'Pending'])
      expect(await countInvoices()).toBe(0)
    })

    it('shows the admin the cars, dates, delivery and drivers', async () => {
      const { body } = await getBooking(ADMIN)

      expect(body).toMatchObject({ customerName: 'Sara Haddad', customerEmail: 'sara@example.com', totalAmount: 350 })
      expect(body.items[0]).toMatchObject({
        carName: 'Kia Rio',
        carImage: '/front.jpg',
        itemTotal: 125,
        location: { pickupType: 'Delivery', deliveryAddress: 'Main street 5, Saida', deliveryFee: 25 },
        drivers: [{ driverUserId: SARA.id, fullName: 'Sara Haddad' }],
      })
      expect(new Date(body.items[0].startDate).toISOString()).toBe('2090-01-01T08:00:00.000Z')
    })
  })

  describe('approving', () => {
    it('approves the booking and its cars, saves who did it and creates the invoice', async () => {
      const { status, body } = await review('Approved', 'Bring your license')

      expect(status).toBe(200)
      expect(body).toMatchObject({ bookingStatus: 'Approved', reviewedBy: ADMIN.id, adminNotes: 'Bring your license' })
      expect(body.reviewedAt).not.toBeNull()
      expect(getItemStatuses(body)).toEqual(['Approved', 'Approved'])

      const invoices = await pool.query('SELECT total_amount::float AS total, invoice_status AS status FROM invoices')
      expect(invoices.rows).toEqual([{ total: 350, status: 'Unpaid' }])
    })

    it('keeps the cars blocked for other customers', async () => {
      await review('Approved')

      expect((await book(OMAR)).status).toBe(409)
    })

    it('remembers in the history which admin approved it', async () => {
      await review('Approved')

      const history = await pool.query(
        'SELECT new_status AS status, changed_by AS admin FROM booking_status_history ORDER BY id DESC LIMIT 1',
      )
      expect(history.rows).toEqual([{ status: 'Approved', admin: ADMIN.id }])
    })

    it.each([
      {
        name: 'is in maintenance',
        sql: `INSERT INTO maintenance (car_id, start_date, end_date, maintenance_status)
              VALUES (2, '2090-01-01', '2090-01-05', 'Scheduled')`,
      },
      { name: 'is retired', sql: "UPDATE cars SET car_status = 'Retired' WHERE id = 2" },
    ])('is refused when one car $name, and changes nothing', async ({ sql }) => {
      await pool.query(sql)

      const res = await review('Approved')

      expect(res.status).toBe(409)
      expect(res.body.error).toBe('Not available for these dates: BMW M4.')
      expect((await getBooking(ADMIN)).body.bookingStatus).toBe('Pending')
      expect(await countInvoices()).toBe(0)
    })

    it('happens only once, even when five admins click at the same time', async () => {
      const responses = await Promise.all([1, 2, 3, 4, 5].map(() => review('Approved')))

      expect(responses.map((res) => res.status).sort()).toEqual([200, 409, 409, 409, 409])
      expect(await countInvoices()).toBe(1)
    })

    it('is refused after the hold has expired', async () => {
      await pool.query("UPDATE bookings SET hold_expires_at = NOW() - INTERVAL '1 minute'")

      expect((await review('Approved')).status).toBe(409)
    })
  })

  describe('rejecting', () => {
    it('rejects the booking and its cars without an invoice', async () => {
      const { status, body } = await review('Rejected', 'License is not clear')

      expect(status).toBe(200)
      expect(body).toMatchObject({
        bookingStatus: 'Rejected',
        reviewedBy: ADMIN.id,
        adminNotes: 'License is not clear',
      })
      expect(getItemStatuses(body)).toEqual(['Rejected', 'Rejected'])
      expect(await countInvoices()).toBe(0)
    })

    it('lets another customer book the same cars', async () => {
      expect((await book(OMAR)).status).toBe(409)

      await review('Rejected', 'License is not clear')

      expect((await book(OMAR)).status).toBe(201)
    })

    it('needs a reason', async () => {
      expect((await review('Rejected')).status).toBe(400)
      expect((await review('Rejected', '   ')).status).toBe(400)
    })
  })

  it.each(['Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed'])(
    'cannot review a booking that is already %s',
    async (bookingStatus) => {
      await pool.query('UPDATE bookings SET booking_status = $1', [bookingStatus])

      const res = await review('Approved')

      expect(res.status).toBe(409)
      expect(res.body.error).toBe(`This booking is already ${bookingStatus.toLowerCase()}.`)
    },
  )

  it('answers 404 for a missing booking and 400 for a wrong decision', async () => {
    expect((await review('Approved', undefined, 99)).status).toBe(404)
    expect((await review('Maybe')).status).toBe(400)
  })

  describe('handing cars over and getting them back', () => {
    it('completes the booking when the last car is back', async () => {
      await review('Approved')
      await pay()
      await changeItem(KIA_ITEM_ID, 'Active')
      await changeItem(BMW_ITEM_ID, 'Active')

      const firstCarBack = await changeItem(KIA_ITEM_ID, 'Completed')
      expect(firstCarBack.body.bookingStatus).toBe('Approved')

      const lastCarBack = await changeItem(BMW_ITEM_ID, 'Completed')
      expect(lastCarBack.body.bookingStatus).toBe('Completed')
    })

    it('waits until the customer pays', async () => {
      await review('Approved')
      await pool.query("INSERT INTO payments (booking_id, amount, payment_status) VALUES (1, 350, 'Pending')")

      const beforePaying = await changeItem(KIA_ITEM_ID, 'Active')
      expect(beforePaying.status).toBe(409)
      expect(beforePaying.body.error).toBe('The customer has to pay before the car can be handed over.')
      expect(getItemStatuses((await getBooking(ADMIN)).body)).toEqual(['Approved', 'Approved'])

      await pool.query("UPDATE payments SET payment_status = 'Paid'")
      expect((await changeItem(KIA_ITEM_ID, 'Active')).status).toBe(200)
    })

    it('congratulates the customer once for each car, and only at the handover', async () => {
      await review('Approved')
      await pay()
      await changeItem(KIA_ITEM_ID, 'Active')
      await changeItem(KIA_ITEM_ID, 'Active')
      await changeItem(KIA_ITEM_ID, 'Completed')

      const { rows } = await pool.query(
        `SELECT bookings.user_id = notifications.user_id AS "isForCustomer", message
         FROM notifications, bookings
         WHERE bookings.id = 1 AND title = 'Enjoy your car!'`,
      )
      expect(rows).toEqual([{ isForCustomer: true, message: expect.stringMatching(/^Congratulations! You received the Kia/) }])
    })

    it('updates the delivery at the same time', async () => {
      await review('Approved')
      await pay()

      const handedOver = await changeItem(KIA_ITEM_ID, 'Active')
      expect(handedOver.body.items[0].location.deliveryStatus).toBe('Delivered')
      expect(handedOver.body.items[1].location.deliveryStatus).toBe('Pending')

      const returned = await changeItem(KIA_ITEM_ID, 'Completed')
      expect(returned.body.items[0].location.deliveryStatus).toBe('Returned')
    })

    it('shows each booking under the step it is waiting for', async () => {
      const getSteps = async () => ({
        approval: await getIds({ step: 'approval' }),
        payment: await getIds({ step: 'payment' }),
        handover: await getIds({ step: 'handover' }),
        return: await getIds({ step: 'return' }),
      })
      const nothing = { approval: [], payment: [], handover: [], return: [] }

      expect(await getSteps()).toEqual({ ...nothing, approval: [1] })

      await review('Approved')
      expect(await getSteps()).toEqual({ ...nothing, payment: [1] })

      await pay()
      expect(await getSteps()).toEqual({ ...nothing, handover: [1] })

      await changeItem(KIA_ITEM_ID, 'Active')
      expect(await getSteps()).toEqual({ ...nothing, handover: [1], return: [1] })

      await changeItem(BMW_ITEM_ID, 'Active')
      expect(await getSteps()).toEqual({ ...nothing, return: [1] })

      await changeItem(KIA_ITEM_ID, 'Completed')
      await changeItem(BMW_ITEM_ID, 'Completed')
      expect(await getSteps()).toEqual(nothing)
    })

    it('cannot hand over a car before approval, or get it back before handing it over', async () => {
      expect((await changeItem(KIA_ITEM_ID, 'Active')).status).toBe(409)

      await review('Approved')

      expect((await changeItem(KIA_ITEM_ID, 'Completed')).status).toBe(409)
      expect((await changeItem(99, 'Active')).status).toBe(404)
    })
  })

  describe('who can see a booking', () => {
    it('shows it to the customer who made it, but not to another customer', async () => {
      expect((await getBooking(SARA)).status).toBe(200)
      expect((await getBooking(OMAR)).status).toBe(404)
    })

    it('shows it to its driver, but not to the other members of the company', async () => {
      await pool.query(`
        INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Haddad Travel');
        INSERT INTO company_members (company_id, user_id, membership_status) VALUES (1, 3, 'Active');
        UPDATE bookings SET company_id = 1;
      `)
      expect((await getBooking(OMAR)).status).toBe(404)

      await pool.query('INSERT INTO booking_drivers (booking_item_id, driver_user_id) VALUES (1, 3)')
      expect((await getBooking(OMAR)).body.companyName).toBe('Haddad Travel')
    })
  })

  describe('the list of all bookings', () => {
    beforeEach(async () => {
      await review('Approved')
      await book(OMAR, [rent(KIA_ID, '2090-03-01', '2090-03-02')])
      await book(SARA, [rent(BMW_ID, '2090-04-01', '2090-04-02')])
      await review('Rejected', 'Sorry', 3)
    })

    it('puts pending requests first', async () => {
      expect(await getIds()).toEqual([2, 3, 1])
    })

    it.each([
      { filters: { search: 'omar' }, ids: [2] },
      { filters: { search: 'bmw' }, ids: [3, 1] },
      { filters: { search: '#2' }, ids: [2] },
      { filters: { status: 'Approved' }, ids: [1] },
      { filters: { search: 'sara', status: 'Rejected' }, ids: [3] },
      { filters: { page: 2, limit: 2 }, ids: [1] },
    ])('can be filtered with $filters', async ({ filters, ids }) => {
      expect(await getIds(filters)).toEqual(ids)
    })
  })
})
