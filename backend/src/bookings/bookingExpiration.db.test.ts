import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const confirmation = process.env.CONFIRM_DISPOSABLE_LOCAL_TEST_DATABASE

const RENTAL_DATES = {
  start: '2090-01-05T08:00:00.000Z',
  end: '2090-01-10T08:00:00.000Z',
}

const PAST_HOLD_EXPIRY = '2000-01-01T00:00:00.000Z'
const FUTURE_HOLD_EXPIRY = '2999-01-01T00:00:00.000Z'

describe.skipIf(!testDatabaseUrl)('booking expiration releases vehicle holds', () => {
  let pool: Pool
  let expireOverdueBookings: typeof import('./bookingService.js')['expireOverdueBookings']
  let createBooking: typeof import('./bookingService.js')['createBooking']
  let isCarAvailable: typeof import('../maintenance/maintenanceRepository.js')['isCarAvailable']
  let userId: number | null = null
  let carId: number | null = null
  let bookingIds: number[] = []

  beforeAll(async () => {
    if (confirmation !== 'yes') {
      throw new Error('Set CONFIRM_DISPOSABLE_LOCAL_TEST_DATABASE=yes only for a disposable local test database.')
    }

    const databaseUrl = new URL(testDatabaseUrl!)
    const hostname = databaseUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1))

    if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) {
      throw new Error('Booking expiration integration tests only allow a local PostgreSQL host.')
    }
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests create and remove data, so "${databaseName}" must end in "_test".`)
    }

    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    ;({ expireOverdueBookings, createBooking } = await import('./bookingService.js'))
    ;({ isCarAvailable } = await import('../maintenance/maintenanceRepository.js'))

    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  afterEach(async () => {
    if (bookingIds.length > 0) {
      await pool.query(
        `DELETE FROM booking_locations
         WHERE booking_item_id IN (
           SELECT id FROM booking_items WHERE booking_id = ANY($1::int[])
         )`,
        [bookingIds],
      )
      await pool.query(
        `DELETE FROM booking_drivers
         WHERE booking_item_id IN (
           SELECT id FROM booking_items WHERE booking_id = ANY($1::int[])
         )`,
        [bookingIds],
      )
      await pool.query('DELETE FROM booking_status_history WHERE booking_id = ANY($1::int[])', [bookingIds])
      await pool.query('DELETE FROM booking_items WHERE booking_id = ANY($1::int[])', [bookingIds])
      await pool.query('DELETE FROM bookings WHERE id = ANY($1::int[])', [bookingIds])
    }

    if (userId !== null) {
      await pool.query('DELETE FROM notifications WHERE user_id = $1', [userId])
      await pool.query('DELETE FROM user_documents WHERE user_id = $1', [userId])
      await pool.query('DELETE FROM customer_profiles WHERE user_id = $1', [userId])
    }
    if (carId !== null) {
      await pool.query('DELETE FROM cars WHERE id = $1', [carId])
    }
    if (userId !== null) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId])
    }

    userId = null
    carId = null
    bookingIds = []
  })

  afterAll(async () => {
    await pool?.end()
  })

  async function createEligibleCustomerAndCar() {
    const user = await pool.query<{ id: number }>(
      `INSERT INTO users (full_name, role, account_status)
       VALUES ('SCRUM-173 test customer', 'Customer', 'Active')
       RETURNING id`,
    )
    userId = user.rows[0].id

    await pool.query(
      `INSERT INTO customer_profiles (user_id, customer_type)
       VALUES ($1, 'Individual')`,
      [userId],
    )
    await pool.query(
      `INSERT INTO user_documents (user_id, document_type, document_side, verification_status, expiry_date)
       VALUES
         ($1, 'Passport', NULL, 'Approved', NULL),
         ($1, 'Driving License', 'Front', 'Approved', '2999-01-01'),
         ($1, 'Driving License', 'Back', 'Approved', '2999-01-01')`,
      [userId],
    )

    const car = await pool.query<{ id: number }>(
      `INSERT INTO cars (
         brand, model, year, license_plate, description, daily_price,
         transmission, fuel_type, seats, doors, car_status
       ) VALUES ('SCRUM', '173 Test Car', 2024, $1,
         'Disposable integration test car', 50, 'Automatic', 'Petrol', 5, 4, 'Active')
       RETURNING id`,
      [`SCRUM173-${userId}`],
    )
    carId = car.rows[0].id
  }

  async function expectNoOtherDueBookings() {
    const result = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM bookings
       WHERE booking_status = 'Pending'
         AND hold_expires_at IS NOT NULL
         AND hold_expires_at <= NOW()`,
    )
    expect(result.rows[0].count).toBe(0)
  }

  async function createPendingBooking(holdExpiresAt: string | null): Promise<number> {
    const booking = await pool.query<{ id: number }>(
      `INSERT INTO bookings (user_id, hold_expires_at)
       VALUES ($1, $2)
       RETURNING id`,
      [userId, holdExpiresAt],
    )
    const bookingId = booking.rows[0].id
    bookingIds.push(bookingId)

    await pool.query(
      `INSERT INTO booking_items (
         booking_id, car_id, start_date, end_date, daily_price_snapshot
       ) VALUES ($1, $2, $3, $4, 50)`,
      [bookingId, carId, RENTAL_DATES.start, RENTAL_DATES.end],
    )

    return bookingId
  }

  async function getStatuses(bookingId: number) {
    const result = await pool.query<{ booking_status: string; item_status: string }>(
      `SELECT bookings.booking_status, booking_items.item_status
       FROM bookings
       JOIN booking_items ON booking_items.booking_id = bookings.id
       WHERE bookings.id = $1`,
      [bookingId],
    )
    return result.rows[0]
  }

  it('expires an overdue booking and allows a new overlapping request', async () => {
    await expectNoOtherDueBookings()
    await createEligibleCustomerAndCar()
    const expiredBookingId = await createPendingBooking(PAST_HOLD_EXPIRY)

    await expect(expireOverdueBookings()).resolves.toEqual({ bookingsExpired: 1, itemsExpired: 1 })
    await expect(getStatuses(expiredBookingId)).resolves.toEqual({
      booking_status: 'Expired',
      item_status: 'Expired',
    })
    await expect(isCarAvailable(carId!, RENTAL_DATES.start, RENTAL_DATES.end)).resolves.toBe(true)

    const newBookingId = await createBooking(userId!, {
      items: [{
        carId: carId!,
        startDate: RENTAL_DATES.start,
        endDate: RENTAL_DATES.end,
        pickupType: 'Office',
        driverUserIds: [userId!],
      }],
    })
    bookingIds.push(newBookingId)

    await expect(getStatuses(newBookingId)).resolves.toEqual({
      booking_status: 'Pending',
      item_status: 'Pending',
    })
  })

  it('leaves a future-expiry booking Pending and blocking availability', async () => {
    await expectNoOtherDueBookings()
    await createEligibleCustomerAndCar()
    const bookingId = await createPendingBooking(FUTURE_HOLD_EXPIRY)

    await expect(expireOverdueBookings()).resolves.toEqual({ bookingsExpired: 0, itemsExpired: 0 })
    await expect(getStatuses(bookingId)).resolves.toEqual({
      booking_status: 'Pending',
      item_status: 'Pending',
    })
    await expect(isCarAvailable(carId!, RENTAL_DATES.start, RENTAL_DATES.end)).resolves.toBe(false)
  })

  it('leaves a NULL-expiry booking Pending and blocking availability', async () => {
    await expectNoOtherDueBookings()
    await createEligibleCustomerAndCar()
    const bookingId = await createPendingBooking(null)

    await expect(expireOverdueBookings()).resolves.toEqual({ bookingsExpired: 0, itemsExpired: 0 })
    await expect(getStatuses(bookingId)).resolves.toEqual({
      booking_status: 'Pending',
      item_status: 'Pending',
    })
    await expect(isCarAvailable(carId!, RENTAL_DATES.start, RENTAL_DATES.end)).resolves.toBe(false)
  })
})
