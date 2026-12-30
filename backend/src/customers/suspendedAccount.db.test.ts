import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFrom, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const PASSWORD = 'Passw0rd1'

describe.skipIf(!testDatabaseUrl)('suspending a customer, from start to finish', () => {
  let app: Express
  let pool: Pool
  let adminToken: string
  let saraId: number
  let saraToken: string

  async function register(fullName: string, email: string) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ fullName, email, phone: '+96170123456', password: PASSWORD, customerType: 'Individual' })
    expect(res.status).toBe(201)
    return { id: res.body.user.id as number, token: loginTokenFrom(res) }
  }

  function changeStatusOfSara(accountStatus: string) {
    return request(app)
      .patch(`/api/users/${saraId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus })
  }

  function openAccountOfSara() {
    return request(app).get('/api/auth/me').set('Authorization', `Bearer ${saraToken}`)
  }

  function logInAsSara() {
    return request(app).post('/api/auth/login').send({ email: 'sara@example.com', password: PASSWORD })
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
    await pool.query('TRUNCATE users RESTART IDENTITY CASCADE')

    const admin = await register('Admin One', 'admin@example.com')
    await pool.query("UPDATE users SET role = 'Admin' WHERE id = $1", [admin.id])
    adminToken = admin.token

    const sara = await register('Sara Haddad', 'sara@example.com')
    saraId = sara.id
    saraToken = sara.token
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('an active customer can use the account and log in', async () => {
    expect((await openAccountOfSara()).status).toBe(200)
    expect((await logInAsSara()).status).toBe(200)
  })

  it.each([
    { accountStatus: 'Suspended', message: 'This account is suspended. Contact support.' },
    { accountStatus: 'Deactivated', message: 'This account is deactivated. Contact support.' },
  ])('a $accountStatus customer is logged out at once and cannot log in', async ({ accountStatus, message }) => {
    expect((await changeStatusOfSara(accountStatus)).status).toBe(200)

    expect((await openAccountOfSara()).status).toBe(401)

    const login = await logInAsSara()
    expect(login.status).toBe(403)
    expect(login.body).toEqual({ error: message })
  })

  it('a suspended customer cannot book a car', async () => {
    await changeStatusOfSara('Suspended')

    const res = await request(app).post('/api/bookings').set('Authorization', `Bearer ${saraToken}`).send({ items: [] })

    expect(res.status).toBe(401)
  })

  it('a reactivated customer can log in again', async () => {
    await changeStatusOfSara('Suspended')
    await changeStatusOfSara('Active')

    expect((await logInAsSara()).status).toBe(200)
  })

  it('a customer cannot change an account status, not even their own', async () => {
    const res = await request(app)
      .patch(`/api/users/${saraId}/status`)
      .set('Authorization', `Bearer ${saraToken}`)
      .send({ accountStatus: 'Active' })

    expect(res.status).toBe(403)
  })
})
