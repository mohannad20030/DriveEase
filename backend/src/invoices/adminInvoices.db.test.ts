import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('admin invoices with a real database', () => {
  let app: Express
  let pool: Pool

  async function getInvoices(filters = {}) {
    const res = await request(app)
      .get('/api/invoices')
      .query(filters)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
    expect(res.status).toBe(200)
    return res.body
  }

  function changeStatus(invoiceId: number | string, invoiceStatus: string) {
    return request(app)
      .patch(`/api/invoices/${invoiceId}/status`)
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)
      .send({ invoiceStatus })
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
      INSERT INTO invoices (booking_id, invoice_number, total_amount, invoice_status, issue_date)
      VALUES
        (1, 'INV-2026-000001', 300, 'Cancelled', '2026-01-01'),
        (1, 'INV-2026-000002', 325.50, 'Unpaid', '2026-01-02'),
        (2, 'INV-2026-000003', 80, 'Paid', '2026-01-03');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('shows all invoices with the customer and the booking, newest first', async () => {
    const invoices = await getInvoices()

    expect(invoices.data.map((invoice: { id: number }) => invoice.id)).toEqual([3, 2, 1])
    expect(invoices.data[1]).toMatchObject({
      bookingId: 1,
      customerName: 'Sara Haddad',
      invoiceNumber: 'INV-2026-000002',
      totalAmount: 325.5,
      invoiceStatus: 'Unpaid',
    })
  })

  it.each([
    { filters: { search: 'omar' }, ids: [3] },
    { filters: { search: '#1' }, ids: [2, 1] },
    { filters: { search: 'inv-2026-000002' }, ids: [2] },
    { filters: { status: 'Paid' }, ids: [3] },
    { filters: { search: 'sara', status: 'Cancelled' }, ids: [1] },
  ])('filters the invoices with $filters', async ({ filters, ids }) => {
    const invoices = await getInvoices(filters)

    expect(invoices.data.map((invoice: { id: number }) => invoice.id)).toEqual(ids)
    expect(invoices.total).toBe(ids.length)
  })

  it.each(['Paid', 'Cancelled'])('marks an unpaid invoice as %s', async (newStatus) => {
    const res = await changeStatus(2, newStatus)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: 2, customerName: 'Sara Haddad', invoiceStatus: newStatus })
    expect((await getInvoices({ search: 'INV-2026-000002' })).data[0].invoiceStatus).toBe(newStatus)
  })

  it('refuses to reopen a cancelled invoice when the booking has a newer one', async () => {
    const res = await changeStatus(1, 'Unpaid')

    expect(res.status).toBe(409)
    expect(res.body.error).toBe('This booking already has another invoice.')
  })

  it('reopens a cancelled invoice when the booking has no other one', async () => {
    await changeStatus(2, 'Cancelled')

    expect((await changeStatus(1, 'Unpaid')).status).toBe(200)
  })

  it('shows one page at a time', async () => {
    const secondPage = await getInvoices({ page: 2, limit: 2 })

    expect(secondPage).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 })
    expect(secondPage.data).toHaveLength(1)
  })

  it('answers 404 for a missing invoice and 400 for a wrong id or status', async () => {
    expect((await changeStatus(99, 'Paid')).status).toBe(404)
    expect((await changeStatus('one', 'Paid')).status).toBe(400)
    expect((await changeStatus(1, 'Free')).status).toBe(400)
  })
})
