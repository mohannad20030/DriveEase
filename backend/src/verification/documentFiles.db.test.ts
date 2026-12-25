import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type * as CompanyDocumentRepository from './companyDocumentRepository.js'
import type * as UserDocumentRepository from './userDocumentRepository.js'
import type * as VerificationRepository from './verificationRepository.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const USER_ID = 1
const COMPANY_ID = 1
const OTHER_COMPANY_ID = 2
const passport = { data: Buffer.from('passport photo'), mimeType: 'image/jpeg' }
const registration = { data: Buffer.from('registration pdf'), mimeType: 'application/pdf' }

describe.skipIf(!testDatabaseUrl)('document files in a real database', () => {
  let pool: Pool
  let userDocuments: typeof UserDocumentRepository
  let companyDocuments: typeof CompanyDocumentRepository
  let repository: typeof VerificationRepository

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    userDocuments = await import('./userDocumentRepository.js')
    companyDocuments = await import('./companyDocumentRepository.js')
    repository = await import('./verificationRepository.js')
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE users RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara', 'Customer', 'Active');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (1, 'Company');
      INSERT INTO companies (customer_profile_id, company_name) VALUES (1, 'Acme');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('saves a personal document and gives the same file back', async () => {
    const document = await userDocuments.createUserDocument({
      userId: USER_ID,
      documentType: 'Passport',
      file: passport,
    })

    expect(document).toMatchObject({ documentType: 'Passport', hasFile: true })
    expect(await userDocuments.findUserDocumentFile(document.id)).toEqual({ userId: USER_ID, ...passport })
  })

  it('saves a company document, and finds it only for that company', async () => {
    const document = await companyDocuments.createCompanyDocument({
      companyId: COMPANY_ID,
      documentType: 'Commercial Registration',
      file: registration,
    })

    expect(await companyDocuments.findCompanyDocumentFile(COMPANY_ID, document.id)).toEqual(registration)
    expect(await companyDocuments.findCompanyDocumentFile(OTHER_COMPANY_ID, document.id)).toBeNull()
  })

  it('marks an old document that has no file in the database', async () => {
    await pool.query("INSERT INTO user_documents (user_id, document_type, file_url) VALUES (1, 'Passport', 'old.png')")

    const [document] = await userDocuments.findUserDocumentsByUserId(USER_ID)

    expect(document.hasFile).toBe(false)
    expect(await userDocuments.findUserDocumentFile(document.id)).toBeNull()
  })

  it('never puts the file itself in the lists', async () => {
    await userDocuments.createUserDocument({ userId: USER_ID, documentType: 'Passport', file: passport })

    const [myDocument] = await userDocuments.findUserDocumentsByUserId(USER_ID)
    const [waitingDocument] = await repository.listPendingDocuments()

    expect(myDocument).not.toHaveProperty('data')
    expect(waitingDocument).toMatchObject({ kind: 'user', hasFile: true })
    expect(waitingDocument).not.toHaveProperty('data')
  })
})
