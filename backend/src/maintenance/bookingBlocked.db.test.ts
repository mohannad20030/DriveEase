import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const CAR_ID = 1
const OTHER_CAR_ID = 2
const BOOKING_ID = 1

const MAINTENANCE_DATES = { from: '2090-01-05T08:00:00.000Z', until: '2090-01-10T08:00:00.000Z' }
const DATES_DURING_MAINTENANCE = { from: '2090-01-06T08:00:00.000Z', until: '2090-01-08T08:00:00.000Z' }
const FREE_DATES = { from: '2090-02-01T08:00:00.000Z', until: '2090-02-03T08:00:00.000Z' }

const BLOCKED = {
  message: 'This car is in maintenance during these dates.',
  constraint: 'booking_items_not_during_maintenance',
}

interface Dates {
  from: string
  until: string
}

describe.skipIf(!testDatabaseUrl)('bookings are blocked during maintenance', () => {
  let pool: Pool

  async function addMaintenance(status = 'Scheduled') {
    await pool.query(
      `INSERT INTO maintenance (car_id, start_date, end_date, maintenance_status)
       VALUES ($1, $2, $3, $4)`,
      [CAR_ID, MAINTENANCE_DATES.from, MAINTENANCE_DATES.until, status],
    )
  }

  async function bookCar(dates: Dates, { carId = CAR_ID, status = 'Pending' } = {}) {
    await pool.query(
      `INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status)
       VALUES ($1, $2, $3, $4, 50, $5)`,
      [BOOKING_ID, carId, dates.from, dates.until, status],
    )
  }

  async function countBookedCars() {
    const result = await pool.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM booking_items')
    return result.rows[0].total
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE maintenance, booking_items, bookings, users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('Kia', 'Picanto', 2024, 'T-2', 'Small car', 45, 'Automatic', 'Petrol', 5, 5);
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara', 'Customer', 'Active');
      INSERT INTO bookings (user_id) VALUES (1);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('a new booking', () => {
    it.each(['Scheduled', 'In Progress'])('is refused when maintenance is %s', async (maintenanceStatus) => {
      await addMaintenance(maintenanceStatus)

      await expect(bookCar(DATES_DURING_MAINTENANCE)).rejects.toMatchObject(BLOCKED)
      expect(await countBookedCars()).toBe(0)
    })

    it.each(['Completed', 'Cancelled'])('is saved when maintenance is %s', async (maintenanceStatus) => {
      await addMaintenance(maintenanceStatus)

      await bookCar(DATES_DURING_MAINTENANCE)

      expect(await countBookedCars()).toBe(1)
    })

    it.each([
      { when: 'start before and end inside', from: '2090-01-03T08:00:00.000Z', until: '2090-01-06T08:00:00.000Z' },
      { when: 'start inside and end after', from: '2090-01-09T08:00:00.000Z', until: '2090-01-12T08:00:00.000Z' },
      { when: 'cover all the maintenance', from: '2090-01-03T08:00:00.000Z', until: '2090-01-12T08:00:00.000Z' },
    ])('is refused for dates that $when', async ({ from, until }) => {
      await addMaintenance()

      await expect(bookCar({ from, until })).rejects.toMatchObject(BLOCKED)
    })

    it.each([
      { when: 'end when maintenance starts', from: '2090-01-03T08:00:00.000Z', until: MAINTENANCE_DATES.from },
      { when: 'start when maintenance ends', from: MAINTENANCE_DATES.until, until: '2090-01-12T08:00:00.000Z' },
    ])('is saved for dates that $when', async ({ from, until }) => {
      await addMaintenance()

      await bookCar({ from, until })

      expect(await countBookedCars()).toBe(1)
    })

    it('is saved for another car', async () => {
      await addMaintenance()

      await bookCar(DATES_DURING_MAINTENANCE, { carId: OTHER_CAR_ID })

      expect(await countBookedCars()).toBe(1)
    })
  })

  describe('changing a saved booking', () => {
    it('cannot move it to dates during maintenance', async () => {
      await addMaintenance()
      await bookCar(FREE_DATES)

      const moveBooking = pool.query('UPDATE booking_items SET start_date = $1, end_date = $2', [
        DATES_DURING_MAINTENANCE.from,
        DATES_DURING_MAINTENANCE.until,
      ])

      await expect(moveBooking).rejects.toMatchObject(BLOCKED)
    })

    it('cannot switch it to a car in maintenance', async () => {
      await addMaintenance()
      await bookCar(DATES_DURING_MAINTENANCE, { carId: OTHER_CAR_ID })

      const switchCar = pool.query('UPDATE booking_items SET car_id = $1', [CAR_ID])

      await expect(switchCar).rejects.toMatchObject(BLOCKED)
    })
  })

  describe('when maintenance is added to a car that is already booked', () => {
    beforeEach(async () => {
      await bookCar(DATES_DURING_MAINTENANCE)
      await addMaintenance()
    })

    it('keeps the booking, but it cannot be approved', async () => {
      const approveBooking = pool.query("UPDATE booking_items SET item_status = 'Approved'")

      await expect(approveBooking).rejects.toMatchObject(BLOCKED)
      expect(await countBookedCars()).toBe(1)
    })

    it('can be approved after the maintenance is completed', async () => {
      await pool.query("UPDATE maintenance SET maintenance_status = 'Completed'")

      const result = await pool.query("UPDATE booking_items SET item_status = 'Approved'")

      expect(result.rowCount).toBe(1)
    })

    it.each(['Rejected', 'Cancelled'])('can still be %s', async (itemStatus) => {
      const result = await pool.query('UPDATE booking_items SET item_status = $1', [itemStatus])

      expect(result.rowCount).toBe(1)
    })
  })
})
