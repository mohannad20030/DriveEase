import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const SARA = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const ADMIN = { id: 2, role: 'Admin', accountStatus: 'Active' } as const
const PDF = Buffer.from('%PDF-1.4 test file')

describe.skipIf(!testDatabaseUrl)('uploading the same document again', () => {
  let app: Express
  let pool: Pool

  function upload(fields: Record<string, string>, url = '/api/documents') {
    const upload = request(app).post(url).set('Authorization', `Bearer ${loginTokenFor(SARA)}`)
    for (const [name, value] of Object.entries(fields)) upload.field(name, value)
    return upload.attach('file', PDF, { filename: 'file.pdf', contentType: 'application/pdf' })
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
        ('Sara Haddad', 'Customer', 'Active'), ('Ada Admin', 'Admin', 'Active');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (1, 'Company');
      INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Haddad Travel');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it.each(['Pending', 'Approved'])('refuses a document that is %s', async (status) => {
    expect((await upload({ documentType: 'Passport' })).status).toBe(201)
    await pool.query('UPDATE user_documents SET verification_status = $1', [status])

    expect((await upload({ documentType: 'Passport' })).status).toBe(409)
  })

  it.each(['Rejected', 'Resubmission Required'])('accepts it again after "%s"', async (status) => {
    await upload({ documentType: 'Passport' })
    await pool.query('UPDATE user_documents SET verification_status = $1', [status])

    expect((await upload({ documentType: 'Passport' })).status).toBe(201)
  })

  it('accepts the front and the back of the license once each', async () => {
    const front = { documentType: 'Driving License', documentSide: 'Front' }
    const back = { documentType: 'Driving License', documentSide: 'Back' }

    expect((await upload(front)).status).toBe(201)
    expect((await upload(back)).status).toBe(201)
    expect((await upload(front)).status).toBe(409)
  })

  it('saves only one of two uploads that arrive at the same moment', async () => {
    const answers = await Promise.all([upload({ documentType: 'Passport' }), upload({ documentType: 'Passport' })])
    expect(answers.map((res) => res.status).sort()).toEqual([201, 409])
  })

  it.each([
    { documentType: 'Photo of my cat' },
    { documentType: 'Driving License' },
    { documentType: 'Passport', documentSide: 'Front' },
  ])('refuses the wrong document %o', async (fields) => {
    expect((await upload(fields as Record<string, string>)).status).toBe(400)
  })

  it('has the same rule for company documents', async () => {
    const url = '/api/companies/1/documents'
    expect((await upload({ documentType: 'Tax Certificate' }, url)).status).toBe(201)
    expect((await upload({ documentType: 'Tax Certificate' }, url)).status).toBe(409)
    expect((await upload({ documentType: 'Something' }, url)).status).toBe(400)
  })

  it('gives the admin every document with the status "All"', async () => {
    await upload({ documentType: 'Passport' })
    await pool.query("UPDATE user_documents SET verification_status = 'Rejected'")
    await upload({ documentType: 'Passport' })

    const res = await request(app)
      .get('/api/documents/admin/documents/pending?status=All')
      .set('Authorization', `Bearer ${loginTokenFor(ADMIN)}`)

    expect(res.body.documents.map((document: { verificationStatus: string }) => document.verificationStatus)).toEqual([
      'Rejected',
      'Pending',
    ])
  })
})
