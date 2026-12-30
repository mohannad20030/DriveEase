import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFrom, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const PASSWORD = 'Passw0rd1'

describe.skipIf(!testDatabaseUrl)('reviewing a document, from the admin to the customer', () => {
  let app: Express
  let pool: Pool
  let adminToken: string
  let saraToken: string
  let documentId: number
  let companyId: number
  let companyDocumentId: number

  async function register(fullName: string, email: string) {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ fullName, email, phone: '+96170123456', password: PASSWORD, customerType: 'Individual' })
    expect(res.status).toBe(201)
    return { id: res.body.user.id as number, token: loginTokenFrom(res) }
  }

  async function review(kind: 'user' | 'company', id: number, action: string, notes: string | null) {
    const res = await request(app)
      .post('/api/documents/admin/documents/review')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ kind, documentId: id, action, notes })
    expect(res.status).toBe(200)
  }

  async function getDocuments(path: string, token: string) {
    const res = await request(app).get(path).set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
    return res.body.documents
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
    saraToken = sara.token

    const document = await pool.query(
      "INSERT INTO user_documents (user_id, document_type) VALUES ($1, 'Passport') RETURNING id",
      [sara.id],
    )
    documentId = document.rows[0].id

    const company = await pool.query(
      `INSERT INTO companies (customer_profile_id, company_name)
       SELECT id, 'Haddad Travel' FROM customer_profiles WHERE user_id = $1
       RETURNING id`,
      [sara.id],
    )
    companyId = company.rows[0].id

    const companyDocument = await pool.query(
      "INSERT INTO company_documents (company_id, document_type) VALUES ($1, 'Registration') RETURNING id",
      [companyId],
    )
    companyDocumentId = companyDocument.rows[0].id
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('shows the admin who owns each document', async () => {
    const documents = await getDocuments('/api/documents/admin/documents/pending', adminToken)

    expect(documents).toHaveLength(2)
    expect(documents).toContainEqual(
      expect.objectContaining({ kind: 'user', ownerName: 'Sara Haddad', ownerEmail: 'sara@example.com' }),
    )
    expect(documents).toContainEqual(
      expect.objectContaining({ kind: 'company', ownerName: 'Haddad Travel', ownerEmail: 'sara@example.com' }),
    )
  })

  it('shows the contact email of the company when it has one', async () => {
    await pool.query("UPDATE companies SET contact_email = 'info@haddad.com'")

    const documents = await getDocuments('/api/documents/admin/documents/pending', adminToken)

    expect(documents).toContainEqual(
      expect.objectContaining({ kind: 'company', ownerEmail: 'info@haddad.com' }),
    )
  })

  it.each([
    { action: 'approve', status: 'Approved' },
    { action: 'resubmit', status: 'Resubmission Required' },
    { action: 'reject', status: 'Rejected' },
  ])('shows the customer the note after "$action"', async ({ action, status }) => {
    await review('user', documentId, action, 'A note for Sara')
    await review('company', companyDocumentId, action, 'A note for the company')

    const [personal] = await getDocuments('/api/documents/me', saraToken)
    const [company] = await getDocuments(`/api/companies/${companyId}/documents`, saraToken)

    expect(personal).toMatchObject({ verificationStatus: status, reviewNotes: 'A note for Sara' })
    expect(company).toMatchObject({ verificationStatus: status, reviewNotes: 'A note for the company' })
  })

  it('shows only the note of the last review', async () => {
    await review('user', documentId, 'reject', 'The photo is blurry')
    await review('user', documentId, 'approve', null)

    const [personal] = await getDocuments('/api/documents/me', saraToken)

    expect(personal).toMatchObject({ verificationStatus: 'Approved', reviewNotes: null })
  })
})
