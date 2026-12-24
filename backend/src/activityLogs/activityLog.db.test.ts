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
const PASSWORD = 'Passw0rd1'

const NEW_CAR = {
  categoryId: null,
  brand: 'Kia',
  model: 'Rio',
  year: 2024,
  licensePlate: 'T-1',
  description: 'Small car',
  dailyPrice: 50,
  transmission: 'Automatic',
  fuelType: 'Petrol',
  seats: 5,
  doors: 5,
  carStatus: 'Active',
  images: [{ imageUrl: 'https://example.com/kia.jpg', imageType: 'Exterior' }],
  featureIds: [],
}

describe.skipIf(!testDatabaseUrl)('the activity log with a real database', () => {
  let app: Express
  let pool: Pool

  function send(method: 'post' | 'put' | 'patch' | 'delete', path: string, body = {}, user: typeof ADMIN | typeof SARA = ADMIN) {
    return request(app)[method](path).set('Authorization', `Bearer ${loginTokenFor(user)}`).send(body)
  }

  async function getLogs(filters = {}) {
    const res = await request(app)
      .get('/api/activity-logs')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body
  }

  async function getActions(filters = {}) {
    const logs = await getLogs(filters)
    return logs.data.map((log: { action: string }) => log.action)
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
      VALUES ('Admin One', 'Admin', 'Active'), ('Sara Haddad', 'Customer', 'Active');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('what is saved', () => {
    it('saves a login, but not a wrong password', async () => {
      await request(app).post('/api/auth/register').send({
        fullName: 'Omar Saad',
        email: 'omar@example.com',
        phone: '+96170123456',
        password: PASSWORD,
        customerType: 'Individual',
      })
      await request(app).post('/api/auth/login').send({ email: 'omar@example.com', password: 'Wrong1234' })
      expect(await getActions({ search: 'logged in' })).toEqual([])

      await request(app).post('/api/auth/login').send({ email: 'omar@example.com', password: PASSWORD })

      expect((await getLogs({ search: 'logged in' })).data).toMatchObject([
        { userId: 3, userName: 'Omar Saad', action: 'LOGGED_IN', entity: 'users', entityId: 3 },
      ])
    })

    it('saves changes to cars and maintenance', async () => {
      const { body: car } = await send('post', '/api/cars', NEW_CAR)
      await send('put', `/api/cars/${car.id}`, { ...NEW_CAR, dailyPrice: 60 })
      const { body: maintenance } = await send('post', '/api/maintenance', {
        carId: car.id,
        startDate: '2090-01-01T08:00:00.000Z',
        endDate: '2090-01-02T08:00:00.000Z',
      })
      await send('delete', `/api/maintenance/${maintenance.id}`)
      await send('delete', `/api/cars/${car.id}`)

      const logs = await getLogs()
      expect(logs.data.map((log: { action: string }) => log.action)).toEqual([
        'CAR_DELETED',
        'MAINTENANCE_DELETED',
        'MAINTENANCE_ADDED',
        'CAR_UPDATED',
        'CAR_ADDED',
      ])
      expect(logs.data[4]).toMatchObject({ userName: 'Admin One', entity: 'cars', entityId: car.id })
    })

    it('saves nothing when the action fails', async () => {
      expect((await send('delete', '/api/cars/99')).status).toBe(404)

      expect(await getActions()).toEqual([])
    })

    it.each([
      { action: 'approve', saved: 'DOCUMENT_APPROVED' },
      { action: 'reject', saved: 'DOCUMENT_REJECTED' },
      { action: 'resubmit', saved: 'DOCUMENT_RESUBMISSION_REQUIRED' },
    ])('saves "$saved" when the admin reviews a document', async ({ action, saved }) => {
      await pool.query("INSERT INTO user_documents (user_id, document_type) VALUES (2, 'Passport')")

      await send('post', '/api/documents/admin/documents/review', {
        kind: 'user',
        documentId: 1,
        action,
        notes: 'A note',
      })

      expect((await getLogs()).data).toMatchObject([{ action: saved, entity: 'user_documents', entityId: 1 }])
    })

    it('follows a booking from approval to refund', async () => {
      await pool.query(`
        INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
        VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5);
        INSERT INTO bookings (user_id, booking_status, total_amount) VALUES (2, 'Pending', 50);
        INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_total)
        VALUES (1, 1, '2090-01-01', '2090-01-02', 50, 50);
        INSERT INTO booking_locations (booking_item_id, pickup_type) VALUES (1, 'Office');
      `)

      await send('patch', '/api/bookings/1/review', { decision: 'Approved' })
      await send('post', '/api/payments', { bookingId: 1, paymentMethod: 'Cash on pickup' }, SARA)
      await send('patch', '/api/payments/1/status', { paymentStatus: 'Paid' })
      await send('patch', '/api/bookings/locations/1', { deliveryStatus: 'Picked Up', scheduledTime: null, deliveryFee: 0 })
      await send('patch', '/api/bookings/items/1/status', { itemStatus: 'Active' })
      await send('patch', '/api/bookings/items/1/status', { itemStatus: 'Completed' })
      await send('patch', '/api/payments/1/status', { paymentStatus: 'Refunded' })
      await send('patch', '/api/invoices/1/status', { invoiceStatus: 'Cancelled' })

      expect((await getActions()).reverse()).toEqual([
        'BOOKING_APPROVED',
        'PAYMENT_CREATED',
        'PAYMENT_PAID',
        'DELIVERY_UPDATED',
        'CAR_HANDED_OVER',
        'CAR_RETURNED',
        'PAYMENT_REFUNDED',
        'INVOICE_CANCELLED',
      ])
      expect((await getLogs({ search: 'payment created' })).data[0].userName).toBe('Sara Haddad')
    })
  })

  describe('the list', () => {
    beforeEach(async () => {
      await pool.query(`
        INSERT INTO activity_logs (user_id, action, entity, entity_id, created_at)
        VALUES
          (1, 'CAR_ADDED', 'cars', 5, '2026-01-01T10:00Z'),
          (2, 'LOGGED_IN', 'users', 2, '2026-01-01T22:30Z'),
          (NULL, 'BOOKING_APPROVED', 'bookings', 7, '2026-01-03T10:00Z');
      `)
    })

    it('shows the newest first, with "null" for the system', async () => {
      const logs = await getLogs()

      expect(logs.total).toBe(3)
      expect(logs.data[0]).toMatchObject({ userName: null, action: 'BOOKING_APPROVED', entityId: 7 })
      expect(logs.data[2]).toMatchObject({ userName: 'Admin One', action: 'CAR_ADDED' })
    })

    it.each([
      { filters: { search: 'sara' }, actions: ['LOGGED_IN'] },
      { filters: { search: 'booking approved' }, actions: ['BOOKING_APPROVED'] },
      { filters: { entity: 'cars' }, actions: ['CAR_ADDED'] },
      { filters: { date: '2026-01-01' }, actions: ['CAR_ADDED'] },
      { filters: { date: '2026-01-02' }, actions: ['LOGGED_IN'] },
      { filters: { page: 2, limit: 2 }, actions: ['CAR_ADDED'] },
    ])('can be filtered with $filters', async ({ filters, actions }) => {
      expect(await getActions(filters)).toEqual(actions)
    })
  })
})
