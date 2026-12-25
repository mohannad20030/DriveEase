import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type * as CustomerRepository from './customerRepository.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const ADMIN_ID = 1
const SARA_ID = 2
const OMAR_ID = 3

describe.skipIf(!testDatabaseUrl)('customer SQL against a real database', () => {
  let pool: Pool
  let repository: typeof CustomerRepository

  async function findNames(filters: CustomerRepository.CustomerFilters) {
    const { rows } = await repository.findCustomers(filters, 10, 0)
    return rows.map((customer) => customer.fullName)
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    repository = await import('./customerRepository.js')
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, phone, role, account_status, created_at)
      VALUES
        ('Admin One', NULL, 'Admin', 'Active', '2026-01-01'),
        ('Sara Haddad', '+961 70 111 111', 'Customer', 'Active', '2026-01-02'),
        ('Omar Saad', '+961 70 222 222', 'Customer', 'Suspended', '2026-01-03');
      INSERT INTO user_credentials (user_id, email, password_hash)
      VALUES (1, 'admin@example.com', 'x'), (2, 'sara@example.com', 'x'), (3, 'omar@example.com', 'x');
      INSERT INTO customer_profiles (user_id, customer_type) VALUES (2, 'Individual'), (3, 'Company');
      INSERT INTO companies (customer_profile_id, company_name) VALUES (2, 'Acme');
      INSERT INTO user_documents (user_id, document_type, document_side, verification_status)
      VALUES
        (2, 'Passport', NULL, 'Approved'),
        (2, 'Driving License', 'Front', 'Approved'),
        (2, 'Driving License', 'Back', 'Approved');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('lists customers, newest first, and never admins or password hashes', async () => {
    const { rows, total } = await repository.findCustomers({}, 10, 0)

    expect(total).toBe(2)
    expect(rows.map((customer) => customer.fullName)).toEqual(['Omar Saad', 'Sara Haddad'])
    expect(rows[0]).toMatchObject({ email: 'omar@example.com', customerType: 'Company', isVerified: false })
    expect(JSON.stringify(rows)).not.toContain('password')
  })

  it('returns one page at a time and still counts everyone', async () => {
    const { rows, total } = await repository.findCustomers({}, 1, 1)

    expect(total).toBe(2)
    expect(rows.map((customer) => customer.fullName)).toEqual(['Sara Haddad'])
  })

  it('searches the name, email and phone', async () => {
    expect(await findNames({ search: 'HADDAD' })).toEqual(['Sara Haddad'])
    expect(await findNames({ search: 'omar@' })).toEqual(['Omar Saad'])
    expect(await findNames({ search: '111 111' })).toEqual(['Sara Haddad'])
    expect(await findNames({ search: '%' })).toEqual([])
  })

  it('filters by status, type and verification', async () => {
    expect(await findNames({ status: 'Suspended' })).toEqual(['Omar Saad'])
    expect(await findNames({ customerType: 'Individual' })).toEqual(['Sara Haddad'])
    expect(await findNames({ verified: 'yes' })).toEqual(['Sara Haddad'])
    expect(await findNames({ verified: 'no' })).toEqual(['Omar Saad'])
    expect(await findNames({ verified: 'yes', status: 'Suspended' })).toEqual([])
  })

  it('finds a customer, but not an admin', async () => {
    expect(await repository.findCustomerById(SARA_ID)).toMatchObject({ fullName: 'Sara Haddad' })
    expect(await repository.findCustomerById(ADMIN_ID)).toBeNull()
  })

  it("lists the customer's bookings with their cars", async () => {
    await pool.query(`
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO bookings (user_id, total_amount) VALUES (2, 250.50);
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot)
      VALUES (1, 1, '2090-01-01', '2090-01-02', 50), (1, 2, '2090-01-01', '2090-01-02', 200);
    `)

    expect(await repository.findBookingsOfCustomer(SARA_ID)).toMatchObject([
      { id: 1, bookingStatus: 'Pending', totalAmount: 250.5, cars: 'Kia Rio, BMW M4' },
    ])
    expect(await repository.findBookingsOfCustomer(OMAR_ID)).toEqual([])
  })

  it('changes the status and logs which admin did it', async () => {
    expect(await repository.updateCustomerStatus(SARA_ID, 'Suspended', ADMIN_ID)).toBe(true)

    expect((await repository.findCustomerById(SARA_ID))!.accountStatus).toBe('Suspended')
    const log = await pool.query('SELECT user_id, action, entity_id FROM activity_logs')
    expect(log.rows).toEqual([{ user_id: ADMIN_ID, action: 'ACCOUNT_SUSPENDED', entity_id: SARA_ID }])
  })

  it('never changes the status of an admin', async () => {
    expect(await repository.updateCustomerStatus(ADMIN_ID, 'Suspended', ADMIN_ID)).toBe(false)

    const admin = await pool.query('SELECT account_status FROM users WHERE id = $1', [ADMIN_ID])
    expect(admin.rows[0].account_status).toBe('Active')
  })
})
