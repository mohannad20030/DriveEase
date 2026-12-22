import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type * as MaintenanceRepository from './maintenanceRepository.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const CAR_ID = 1
const BUSY_FROM = '2090-01-05T08:00:00.000Z'
const BUSY_UNTIL = '2090-01-10T08:00:00.000Z'

describe.skipIf(!testDatabaseUrl)('car availability against a real database', () => {
  let pool: Pool
  let repository: typeof MaintenanceRepository

  async function addBooking(itemStatus: string) {
    await pool.query(
      `INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status)
       VALUES (1, $1, $2, $3, 50, $4)`,
      [CAR_ID, BUSY_FROM, BUSY_UNTIL, itemStatus],
    )
  }

  async function addMaintenance(maintenanceStatus: string) {
    await pool.query(
      `INSERT INTO maintenance (car_id, start_date, end_date, maintenance_status)
       VALUES ($1, $2, $3, $4)`,
      [CAR_ID, BUSY_FROM, BUSY_UNTIL, maintenanceStatus],
    )
  }

  function isFreeInTheMiddle() {
    return repository.isCarAvailable(CAR_ID, '2090-01-06T08:00:00.000Z', '2090-01-08T08:00:00.000Z')
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    repository = await import('./maintenanceRepository.js')
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE maintenance, booking_items, bookings, users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors, car_status)
      VALUES ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5, 'Active');
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara', 'Customer', 'Active');
      INSERT INTO bookings (user_id) VALUES (1);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it.each(['Pending', 'Approved', 'Active'])('a booking that is %s keeps the car busy', async (itemStatus) => {
    await addBooking(itemStatus)

    expect(await isFreeInTheMiddle()).toBe(false)
    expect(await repository.getCarSchedule(CAR_ID)).toMatchObject([{ reason: 'Booked' }])
  })

  it.each(['Rejected', 'Cancelled', 'Expired', 'Completed'])('a booking that is %s frees the car', async (itemStatus) => {
    await addBooking(itemStatus)

    expect(await isFreeInTheMiddle()).toBe(true)
    expect(await repository.getCarSchedule(CAR_ID)).toEqual([])
  })

  it.each(['Scheduled', 'In Progress'])('maintenance that is %s keeps the car busy', async (maintenanceStatus) => {
    await addMaintenance(maintenanceStatus)

    expect(await isFreeInTheMiddle()).toBe(false)
    expect(await repository.getCarSchedule(CAR_ID)).toMatchObject([{ reason: 'Maintenance' }])
  })

  it('lets the next rental start at the moment the last one ends', async () => {
    await addBooking('Approved')

    expect(await repository.isCarAvailable(CAR_ID, BUSY_UNTIL, '2090-01-12T08:00:00.000Z')).toBe(true)
  })
})
