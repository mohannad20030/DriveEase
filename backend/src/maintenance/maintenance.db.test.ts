import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type * as MaintenanceRepository from './maintenanceRepository.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const KIA_ID = 1
const BMW_ID = 2

const oilChange = {
  carId: KIA_ID,
  startDate: '2090-01-05T08:00:00.000Z',
  endDate: '2090-01-06T08:00:00.000Z',
  description: 'Oil change',
  maintenanceStatus: 'Scheduled' as const,
}

const newTires = {
  carId: BMW_ID,
  startDate: '2090-03-05T08:00:00.000Z',
  endDate: '2090-03-06T08:00:00.000Z',
  description: '100% new tires',
  maintenanceStatus: 'Completed' as const,
}

describe.skipIf(!testDatabaseUrl)('maintenance SQL against a real database', () => {
  let pool: Pool
  let repository: typeof MaintenanceRepository

  async function findDescriptions(filters: MaintenanceRepository.MaintenanceFilters) {
    const { rows } = await repository.findMaintenance(filters, 10, 0)
    return rows.map((row) => row.description)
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
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2);
      INSERT INTO users (full_name, role, account_status) VALUES ('Sara Haddad', 'Customer', 'Active');
      INSERT INTO bookings (user_id) VALUES (1);
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('creates, edits and deletes maintenance', async () => {
    const id = await repository.insertMaintenance(oilChange)
    expect(await repository.findMaintenanceById(id)).toEqual({
      ...oilChange,
      id,
      carName: 'Kia Rio',
      startDate: new Date(oilChange.startDate),
      endDate: new Date(oilChange.endDate),
    })

    expect(await repository.updateMaintenanceById(id, newTires)).toBe(true)
    expect(await repository.findMaintenanceById(id)).toMatchObject({ carName: 'BMW M4', maintenanceStatus: 'Completed' })

    expect(await repository.deleteMaintenanceById(id)).toBe(true)
    expect(await repository.findMaintenanceById(id)).toBeNull()
  })

  it('reports maintenance that does not exist', async () => {
    expect(await repository.updateMaintenanceById(99, oilChange)).toBe(false)
    expect(await repository.deleteMaintenanceById(99)).toBe(false)
  })

  it('lists the newest first, one page at a time', async () => {
    await repository.insertMaintenance(oilChange)
    await repository.insertMaintenance(newTires)

    const firstPage = await repository.findMaintenance({}, 1, 0)
    const secondPage = await repository.findMaintenance({}, 1, 1)

    expect(firstPage.total).toBe(2)
    expect(firstPage.rows[0].description).toBe('100% new tires')
    expect(secondPage.rows[0].description).toBe('Oil change')
  })

  it('filters by status, and searches the car, the plate and the description', async () => {
    await repository.insertMaintenance(oilChange)
    await repository.insertMaintenance(newTires)

    expect(await findDescriptions({ status: 'Scheduled' })).toEqual(['Oil change'])
    expect(await findDescriptions({ search: 'kia rio' })).toEqual(['Oil change'])
    expect(await findDescriptions({ search: 't-2' })).toEqual(['100% new tires'])
    expect(await findDescriptions({ search: 'OIL' })).toEqual(['Oil change'])
    expect(await findDescriptions({ search: '%' })).toEqual(['100% new tires'])
    expect(await findDescriptions({ search: 'kia', status: 'Completed' })).toEqual([])
  })

  it('shows only the open bookings and maintenance of the chosen car', async () => {
    await pool.query(`
      INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_status)
      VALUES
        (1, 1, '2090-02-01', '2090-02-03', 50, 'Approved'),
        (1, 1, '2090-02-05', '2090-02-06', 50, 'Cancelled'),
        (1, 2, '2090-02-01', '2090-02-03', 200, 'Approved')
    `)
    await repository.insertMaintenance(oilChange)
    await repository.insertMaintenance({ ...oilChange, maintenanceStatus: 'Cancelled' })
    await repository.insertMaintenance({ ...oilChange, carId: BMW_ID })

    expect(await repository.findOpenBookingsOfCar(KIA_ID)).toMatchObject([
      { bookingId: 1, customerName: 'Sara Haddad', itemStatus: 'Approved' },
    ])
    expect(await repository.findOpenMaintenanceOfCar(KIA_ID)).toMatchObject([
      { carId: KIA_ID, maintenanceStatus: 'Scheduled' },
    ])
  })
})
