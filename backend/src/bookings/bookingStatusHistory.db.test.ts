import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const confirmation = process.env.CONFIRM_DISPOSABLE_LOCAL_TEST_DATABASE

interface HistoryRow {
  previous_status: string | null
  new_status: string
  changed_by: number | null
}

describe.skipIf(!testDatabaseUrl)('booking status history migration', () => {
  let pool: Pool
  let migration: string

  beforeAll(async () => {
    if (confirmation !== 'yes') {
      throw new Error('Set CONFIRM_DISPOSABLE_LOCAL_TEST_DATABASE=yes only for a disposable local test database.')
    }

    const databaseUrl = new URL(testDatabaseUrl!)
    const hostname = databaseUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1))

    if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) {
      throw new Error('Booking status history integration tests only allow a local PostgreSQL host.')
    }
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests change database objects and data, so "${databaseName}" must end in "_test".`)
    }

    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))

    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))

    // Recreate the pre-migration state inside the explicitly confirmed local test database.
    await pool.query(`
      DROP TRIGGER IF EXISTS booking_status_history_on_change ON bookings;
      DROP FUNCTION IF EXISTS record_booking_status_history();
      DROP TABLE IF EXISTS booking_status_history;
    `)

    migration = await readFile(
      new URL('../db/migrations/007_create_booking_status_history.sql', import.meta.url),
      'utf8',
    )
    await pool.query(migration)
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE booking_status_history, bookings, users RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, role, account_status)
      VALUES ('Sara', 'Customer', 'Active'), ('Admin', 'Admin', 'Active');
      INSERT INTO bookings (user_id) VALUES (1);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  async function getHistory() {
    const result = await pool.query<HistoryRow>(
      `SELECT previous_status, new_status, changed_by
       FROM booking_status_history
       WHERE booking_id = 1
       ORDER BY id`,
    )
    return result.rows
  }

  async function updateBookingStatusWithActor(actorId: string) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query("SELECT set_config('app.booking_status_changed_by', $1, true)", [actorId])
      await client.query("UPDATE bookings SET booking_status = 'Approved' WHERE id = 1")
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  it('creates the history objects and can apply the migration more than once', async () => {
    await pool.query(migration)

    const result = await pool.query<{ table_exists: boolean; trigger_exists: boolean }>(
      `SELECT
         to_regclass('public.booking_status_history') IS NOT NULL AS table_exists,
         EXISTS (
           SELECT 1 FROM pg_trigger
           WHERE tgname = 'booking_status_history_on_change'
             AND NOT tgisinternal
         ) AS trigger_exists`,
    )

    expect(result.rows[0]).toEqual({ table_exists: true, trigger_exists: true })
  })

  it('records the initial booking status', async () => {
    await expect(getHistory()).resolves.toEqual([
      { previous_status: null, new_status: 'Pending', changed_by: null },
    ])
  })

  it('records only actual booking status changes', async () => {
    await pool.query("UPDATE bookings SET booking_status = 'Approved' WHERE id = 1")
    await pool.query('UPDATE bookings SET total_amount = 125 WHERE id = 1')
    await pool.query("UPDATE bookings SET booking_status = 'Approved' WHERE id = 1")

    await expect(getHistory()).resolves.toEqual([
      { previous_status: null, new_status: 'Pending', changed_by: null },
      { previous_status: 'Pending', new_status: 'Approved', changed_by: null },
    ])
  })

  it('records an actor only when explicitly supplied in transaction-local context', async () => {
    await updateBookingStatusWithActor('2')

    await expect(getHistory()).resolves.toEqual([
      { previous_status: null, new_status: 'Pending', changed_by: null },
      { previous_status: 'Pending', new_status: 'Approved', changed_by: 2 },
    ])
  })

  it.each(['', 'not-a-number', '2147483648'])(
    'records NULL and allows the status change for invalid actor setting "%s"',
    async (actorId) => {
      await updateBookingStatusWithActor(actorId)

      await expect(getHistory()).resolves.toEqual([
        { previous_status: null, new_status: 'Pending', changed_by: null },
        { previous_status: 'Pending', new_status: 'Approved', changed_by: null },
      ])
    },
  )

  it('records NULL and allows the status change when the actor does not exist', async () => {
    await updateBookingStatusWithActor('999999')

    await expect(getHistory()).resolves.toEqual([
      { previous_status: null, new_status: 'Pending', changed_by: null },
      { previous_status: 'Pending', new_status: 'Approved', changed_by: null },
    ])
  })
})
