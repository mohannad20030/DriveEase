import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const CAR_ID = 1
const EXISTING_BOOKING_ID = 1
const NEW_BOOKING_ID = 2

const EXISTING_DATES = {
  start: '2090-01-05T08:00:00.000Z',
  end: '2090-01-10T08:00:00.000Z',
}

const OVERLAPPING_DATES = {
  start: '2090-01-06T08:00:00.000Z',
  end: '2090-01-08T08:00:00.000Z',
}

const BLOCKED = {
  code: '23P01',
  constraint: 'booking_items_no_overlapping_active_bookings',
}

describe.skipIf(!testDatabaseUrl)('booking item overlap constraint', () => {
  let pool: Pool

  async function addBookingItem(
    bookingId: number,
    dates: { start: string; end: string },
    itemStatus = 'Pending',
  ) {
    await pool.query(
      `INSERT INTO booking_items (
         booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status
       ) VALUES ($1, $2, $3, $4, 50, $5)`,
      [bookingId, CAR_ID, dates.start, dates.end, itemStatus],
    )
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))

    // Simulate an existing database where migration 006 has not been applied.
    await pool.query('TRUNCATE booking_items, bookings, users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      ALTER TABLE booking_items
        DROP CONSTRAINT IF EXISTS booking_items_valid_date_range,
        DROP CONSTRAINT IF EXISTS booking_items_no_overlapping_active_bookings
    `)

    const migration = await readFile(
      new URL('../db/migrations/006_prevent_overlapping_bookings.sql', import.meta.url),
      'utf8',
    )
    await pool.query(migration)
    await pool.query(migration)
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE booking_items, bookings, users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5);
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara', 'Customer', 'Active');
      INSERT INTO bookings (user_id) VALUES (1), (1);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('applies the migration idempotently and validates both constraints', async () => {
    const result = await pool.query<{ conname: string; contype: string; convalidated: boolean }>(
      `SELECT conname, contype, convalidated
       FROM pg_constraint
       WHERE conrelid = 'booking_items'::regclass
         AND conname = ANY($1::text[])`,
      [[
        'booking_items_valid_date_range',
        'booking_items_no_overlapping_active_bookings',
      ]],
    )

    expect(result.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        conname: 'booking_items_valid_date_range',
        contype: 'c',
        convalidated: true,
      }),
      expect.objectContaining({
        conname: 'booking_items_no_overlapping_active_bookings',
        contype: 'x',
        convalidated: true,
      }),
    ]))
    expect(result.rows).toHaveLength(2)
  })

  it.each(['Pending', 'Approved', 'Active'])(
    'rejects overlapping dates when the existing item is %s',
    async (itemStatus) => {
      await addBookingItem(EXISTING_BOOKING_ID, EXISTING_DATES, itemStatus)

      await expect(
        addBookingItem(NEW_BOOKING_ID, OVERLAPPING_DATES),
      ).rejects.toMatchObject(BLOCKED)
    },
  )

  it('allows adjacent rentals for the same car', async () => {
    await addBookingItem(EXISTING_BOOKING_ID, EXISTING_DATES)

    await expect(
      addBookingItem(NEW_BOOKING_ID, {
        start: EXISTING_DATES.end,
        end: '2090-01-12T08:00:00.000Z',
      }),
    ).resolves.toBeUndefined()
  })

  it.each(['Rejected', 'Cancelled', 'Expired', 'Completed'])(
    'allows overlapping dates when the existing item is %s',
    async (itemStatus) => {
      await addBookingItem(EXISTING_BOOKING_ID, EXISTING_DATES, itemStatus)

      await expect(
        addBookingItem(NEW_BOOKING_ID, OVERLAPPING_DATES),
      ).resolves.toBeUndefined()
    },
  )

  it('rejects a booking item whose end is not later than its start', async () => {
    await expect(
      addBookingItem(NEW_BOOKING_ID, {
        start: EXISTING_DATES.start,
        end: EXISTING_DATES.start,
      }),
    ).rejects.toMatchObject({
      code: '23514',
      constraint: 'booking_items_valid_date_range',
    })
  })
})
