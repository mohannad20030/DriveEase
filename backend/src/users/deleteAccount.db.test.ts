import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'
import { hashPassword } from '../utils/password.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const PASSWORD = 'Passw0rd1'
const ADMIN = { id: 1, role: 'Admin', accountStatus: 'Active' } as const
const SARA = { id: 2, role: 'Customer', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('deleting an account with a real database', () => {
  let app: Express
  let pool: Pool

  function deleteAccount(user: typeof ADMIN | typeof SARA, currentPassword = PASSWORD) {
    return request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send({ currentPassword })
  }

  function logIn() {
    return request(app).post('/api/auth/login').send({ email: 'sara@example.com', password: PASSWORD })
  }

  async function count(table: string) {
    const result = await pool.query(`SELECT COUNT(*)::int AS total FROM ${table}`)
    return result.rows[0].total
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
    const passwordHash = await hashPassword(PASSWORD)
    await pool.query('TRUNCATE users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, phone, role, account_status)
      VALUES ('Admin', NULL, 'Admin', 'Active'), ('Sara Haddad', '+96170123456', 'Customer', 'Active'), ('Omar Saad', NULL, 'Customer', 'Active');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (2, 'Company'), (3, 'Individual');
      INSERT INTO companies (customer_profile_id, company_name, registration_number, contact_email)
      VALUES (1, 'Haddad Travel', 'REG-1', 'sara@example.com');
      INSERT INTO company_members (company_id, user_id, membership_status) VALUES (1, 3, 'Active');
      INSERT INTO company_documents (company_id, document_type) VALUES (1, 'Registration');
      INSERT INTO user_documents (user_id, document_type) VALUES (2, 'Passport'), (3, 'Passport');
      INSERT INTO verification_reviews (document_id, admin_id, decision) VALUES (1, 1, 'Approved');
      INSERT INTO verification_reviews (company_document_id, admin_id, decision) VALUES (1, 1, 'Approved');
      INSERT INTO notifications (user_id, title, message) VALUES (2, 'Welcome', 'Hi'), (3, 'Welcome', 'Hi');
      INSERT INTO bookings (user_id, company_id, booking_status, total_amount) VALUES (2, 1, 'Completed', 100);
    `)
    await pool.query('INSERT INTO user_credentials (user_id, email, password_hash) VALUES (1, $1, $3), (2, $2, $3)', [
      'admin@example.com',
      'sara@example.com',
      passwordHash,
    ])
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('removes the private data and keeps the rental history', async () => {
    expect((await deleteAccount(SARA)).status).toBe(204)

    const user = await pool.query('SELECT full_name, phone, account_status FROM users WHERE id = 2')
    expect(user.rows).toEqual([{ full_name: 'Deleted user', phone: null, account_status: 'Deactivated' }])

    const company = await pool.query('SELECT registration_number, contact_email FROM companies')
    expect(company.rows).toEqual([{ registration_number: null, contact_email: null }])

    expect(await count('user_documents')).toBe(1)
    expect(await count('company_documents')).toBe(0)
    expect(await count('verification_reviews')).toBe(0)
    expect(await count('notifications')).toBe(1)
    expect(await count('bookings')).toBe(1)
    expect(await count("company_members WHERE membership_status = 'Active'")).toBe(0)
  })

  it('logs the person out and frees the email', async () => {
    expect((await logIn()).status).toBe(200)

    await deleteAccount(SARA)

    expect((await logIn()).status).toBe(401)
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
    expect(me.status).toBe(401)

    const newAccount = await request(app).post('/api/auth/register').send({
      fullName: 'Sara Haddad',
      email: 'sara@example.com',
      phone: '+96170123456',
      password: PASSWORD,
      customerType: 'Individual',
    })
    expect(newAccount.status).toBe(201)
  })

  it('needs the right password', async () => {
    const res = await deleteAccount(SARA, 'wrong-password')

    expect(res.status).toBe(400)
    expect(res.body.details).toHaveProperty('currentPassword')
    expect((await logIn()).status).toBe(200)
  })

  it.each([
    { name: 'their own booking', sql: "UPDATE bookings SET booking_status = 'Pending', company_id = NULL" },
    { name: 'a booking of their company', sql: "UPDATE bookings SET booking_status = 'Approved', user_id = 3" },
  ])('is refused while $name is open', async ({ sql }) => {
    await pool.query(sql)

    const res = await deleteAccount(SARA)

    expect(res.status).toBe(409)
    expect(res.body.error).toContain('You still have an open booking.')
    expect((await logIn()).status).toBe(200)
  })

  it('is not possible for an admin', async () => {
    expect((await deleteAccount(ADMIN)).status).toBe(403)
  })
})
