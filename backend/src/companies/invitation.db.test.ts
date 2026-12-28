import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const OWNER = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const SARA = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const OMAR = { id: 3, role: 'Customer', accountStatus: 'Active' } as const

describe.skipIf(!testDatabaseUrl)('company invitations with a real database', () => {
  let app: Express
  let pool: Pool

  function invite(email: unknown, user: Parameters<typeof loginTokenFor>[0] = OWNER) {
    return request(app)
      .post('/api/companies/me/invitations')
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send({ email })
  }

  function answer(accept: unknown, user: Parameters<typeof loginTokenFor>[0] = SARA) {
    return request(app)
      .patch('/api/companies/invitations/1')
      .set('Authorization', `Bearer ${loginTokenFor(user)}`)
      .send({ accept })
  }

  async function saraStatus() {
    const { rows } = await pool.query('SELECT membership_status FROM company_members WHERE company_id = 1 AND user_id = 2')
    return rows[0]?.membership_status
  }

  async function waitFourMinutes() {
    await pool.query("UPDATE activity_logs SET created_at = created_at - INTERVAL '4 minutes'")
  }

  async function notificationsOf(userId: number) {
    const { rows } = await pool.query('SELECT title FROM notifications WHERE user_id = $1 ORDER BY id', [userId])
    return rows.map((row) => row.title)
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
    await pool.query(`
      INSERT INTO users (full_name, role, account_status) VALUES
        ('Olivia Owner', 'Customer', 'Active'), ('Sara Haddad', 'Customer', 'Active'),
        ('Omar Saab', 'Customer', 'Active'), ('Ada Admin', 'Admin', 'Active'), ('Sam Blocked', 'Customer', 'Suspended');
      INSERT INTO user_credentials (user_id, email, password_hash) VALUES
        (1, 'owner@example.com', 'hash'), (2, 'sara@example.com', 'hash'), (3, 'omar@example.com', 'hash'),
        (4, 'admin@example.com', 'hash'), (5, 'blocked@example.com', 'hash');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES
        (1, 'Company'), (2, 'Individual'), (3, 'Individual'), (5, 'Individual');
      INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Cedar Travel');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('invites a customer, who becomes a member only after accepting', async () => {
    const res = await invite(' Sara@Example.com ')

    expect(res.status).toBe(201)
    expect(res.body.invitation).toEqual({ userId: 2, fullName: 'Sara Haddad', email: 'sara@example.com' })
    expect(await saraStatus()).toBe('Pending')
    expect(await notificationsOf(2)).toEqual(['Company invitation'])

    expect((await answer(true)).status).toBe(204)
    expect(await saraStatus()).toBe('Active')
    expect(await notificationsOf(1)).toEqual(['Invitation accepted'])
  })

  it('saves a declined invitation, and the owner can invite again', async () => {
    await invite('sara@example.com')
    await answer(false)
    expect(await saraStatus()).toBe('Rejected')

    await waitFourMinutes()
    expect((await invite('sara@example.com')).status).toBe(201)
    expect(await saraStatus()).toBe('Pending')
  })

  it('makes the owner wait a few minutes between two invitations', async () => {
    await invite('sara@example.com')

    const tooSoon = await invite('omar@example.com')
    expect(tooSoon.status).toBe(429)
    expect(tooSoon.body.error).toBe('Please wait 3 minutes before the next invitation.')

    await waitFourMinutes()
    expect((await invite('omar@example.com')).status).toBe(201)
  })

  it('sends only one of two invitations that arrive at the same moment', async () => {
    const answers = await Promise.all([invite('sara@example.com'), invite('omar@example.com')])
    expect(answers.map((res) => res.status).sort()).toEqual([201, 429])
  })

  it.each([
    ['nobody@example.com', 404],
    ['admin@example.com', 404],
    ['owner@example.com', 400],
    ['blocked@example.com', 400],
    ['not an email', 400],
    [undefined, 400],
  ])('refuses the email %s', async (email, status) => {
    const res = await invite(email)
    expect(res.status).toBe(status)
    expect(res.body.details.email).toBeTruthy()
  })

  it('does not invite a person who has an invitation or is already a member', async () => {
    await invite('sara@example.com')
    await waitFourMinutes()
    expect((await invite('sara@example.com')).status).toBe(409)

    await answer(true)
    expect((await invite('sara@example.com')).status).toBe(409)
  })

  it('allows only a company to invite, and only the invited person to answer', async () => {
    expect((await invite('omar@example.com', SARA)).status).toBe(403)

    await invite('sara@example.com')
    expect((await answer(true, OMAR)).status).toBe(404)
    expect((await answer('yes')).status).toBe(400)
    expect(await saraStatus()).toBe('Pending')
  })

  it('does not let the owner accept the invitation for the person', async () => {
    await invite('sara@example.com')

    const res = await request(app)
      .patch('/api/companies/me/members/2')
      .set('Authorization', `Bearer ${loginTokenFor(OWNER)}`)
      .send({ membershipStatus: 'Active' })

    expect(res.status).toBe(400)
    expect(await saraStatus()).toBe('Pending')
  })

  it('lets the owner cancel an invitation, so it cannot be accepted anymore', async () => {
    await invite('sara@example.com')

    await request(app)
      .patch('/api/companies/me/members/2')
      .set('Authorization', `Bearer ${loginTokenFor(OWNER)}`)
      .send({ membershipStatus: 'Removed' })

    expect((await answer(true)).status).toBe(404)
    expect(await saraStatus()).toBe('Removed')
  })
})
