import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('admin payments with a real database', () => {
  let app: Express
  let pool: Pool

  async function getPayments(filters = {}) {
    const res = await request(app)
      .get('/api/payments')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body
  }

  function changeStatus(paymentId: number | string, paymentStatus: string) {
    return request(app)
      .patch(`/api/payments/${paymentId}/status`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ paymentStatus })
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
      INSERT INTO bookings (user_id, booking_status) VALUES (2, 'Approved'), (3, 'Approved');
      INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_reference, created_at)
      VALUES
        (1, 325.50, 'Card', 'Paid', 'REF-100', '2026-01-01'),
        (2, 80, 'Cash on pickup', 'Pending', NULL, '2026-01-02'),
        (2, 80, 'Card', 'Failed', 'REF-300', '2026-01-03');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('shows all payments with the customer and the booking, newest first', async () => {
    const payments = await getPayments()

    expect(payments.data.map((payment: { id: number }) => payment.id)).toEqual([3, 2, 1])
    expect(payments.data[2]).toMatchObject({
      bookingId: 1,
      customerName: 'Sara Haddad',
      amount: 325.5,
      paymentMethod: 'Card',
      paymentStatus: 'Paid',
      transactionReference: 'REF-100',
    })
  })

  it.each([
    { filters: { search: 'sara' }, ids: [1] },
    { filters: { search: '#2' }, ids: [3, 2] },
    { filters: { search: 'ref-300' }, ids: [3] },
    { filters: { search: '%' }, ids: [] },
    { filters: { status: 'Pending' }, ids: [2] },
    { filters: { search: 'omar', status: 'Failed' }, ids: [3] },
  ])('filters the payments with $filters', async ({ filters, ids }) => {
    const payments = await getPayments(filters)

    expect(payments.data.map((payment: { id: number }) => payment.id)).toEqual(ids)
    expect(payments.total).toBe(ids.length)
  })

  it('marks a pending payment as paid and leaves the others alone', async () => {
    const res = await changeStatus(2, 'Paid')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: 2, customerName: 'Omar Saad', paymentStatus: 'Paid' })

    const payments = await getPayments()
    expect(payments.data.map((payment: { paymentStatus: string }) => payment.paymentStatus)).toEqual([
      'Failed',
      'Paid',
      'Paid',
    ])
  })

  it('refunds a paid payment', async () => {
    const res = await changeStatus(1, 'Refunded')

    expect(res.status).toBe(200)
    expect(res.body.paymentStatus).toBe('Refunded')
  })

  it.each([
    { paymentId: 2, status: 'pending' },
    { paymentId: 3, status: 'failed' },
  ])('refuses to refund a $status payment', async ({ paymentId }) => {
    const res = await changeStatus(paymentId, 'Refunded')

    expect(res.status).toBe(409)
    expect(res.body.error).toBe('Only a paid payment can be refunded.')
  })

  it('shows one page at a time', async () => {
    const secondPage = await getPayments({ page: 2, limit: 2 })

    expect(secondPage).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 })
    expect(secondPage.data).toHaveLength(1)
  })

  it('answers 404 for a missing payment and 400 for a wrong id or status', async () => {
    expect((await changeStatus(99, 'Paid')).status).toBe(404)
    expect((await changeStatus('one', 'Paid')).status).toBe(400)
    expect((await changeStatus(1, 'Free')).status).toBe(400)
  })
})
