
import type { PoolClient } from 'pg'
import { pool, withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { toSearchPattern } from '../utils/search.js'
import type { MaintenanceInput, MaintenanceStatus } from './maintenanceValidation.js'

export interface BusyRange {
  startDate: string
  endDate: string
  reason: 'Booked' | 'Maintenance'
}

// Returns true if no booking and no maintenance overlaps with these dates.
export async function isCarAvailable(
  carId: number,
  startDate: string,
  endDate: string
): Promise<boolean> {
  const query = `
    SELECT
      NOT EXISTS (
        SELECT 1
        FROM booking_items
        WHERE car_id = $1
          AND item_status IN ('Pending', 'Approved', 'Active')
          AND start_date < $3
          AND end_date > $2
      )
      AND NOT EXISTS (
        SELECT 1
        FROM maintenance
        WHERE car_id = $1
          AND maintenance_status IN ('Scheduled', 'In Progress')
          AND start_date < $3
          AND end_date > $2
      ) AS is_available
  `

  const result = await pool.query(query, [carId, startDate, endDate])

  return result.rows[0].is_available
}

// Gets the dates when the car is booked or in maintenance, from today on.
export async function getCarSchedule(carId: number): Promise<BusyRange[]> {
  const query = `
    SELECT
      start_date AS "startDate",
      end_date AS "endDate",
      'Booked' AS reason
    FROM booking_items
    WHERE car_id = $1
      AND item_status IN ('Pending', 'Approved', 'Active')
      AND end_date >= NOW()

    UNION ALL

    SELECT
      start_date AS "startDate",
      end_date AS "endDate",
      'Maintenance' AS reason
    FROM maintenance
    WHERE car_id = $1
      AND maintenance_status IN ('Scheduled', 'In Progress')
      AND end_date >= NOW()

    ORDER BY "startDate"
  `

  const result = await pool.query(query, [carId])

  return result.rows
}

export interface Maintenance {
  id: number
  carId: number
  carName: string
  startDate: Date
  endDate: Date
  description: string | null
  maintenanceStatus: MaintenanceStatus
}

export interface MaintenanceFilters {
  status?: MaintenanceStatus
  search?: string
}

export interface CarBooking {
  bookingId: number
  customerName: string
  startDate: Date
  endDate: Date
  itemStatus: string
}

const SELECT_MAINTENANCE = `
  SELECT
    maintenance.id,
    maintenance.car_id AS "carId",
    cars.brand || ' ' || cars.model AS "carName",
    maintenance.start_date AS "startDate",
    maintenance.end_date AS "endDate",
    maintenance.description,
    maintenance.maintenance_status AS "maintenanceStatus"
  FROM maintenance
  JOIN cars ON cars.id = maintenance.car_id
`

const MATCHES_FILTERS = `
  WHERE ($1::text IS NULL OR maintenance.maintenance_status = $1)
    AND (
      $2::text IS NULL
      OR cars.brand || ' ' || cars.model ILIKE $2
      OR cars.license_plate ILIKE $2
      OR maintenance.description ILIKE $2
    )
`

// Gets one page of maintenance that matches the filters, and counts how many match in total.
export async function findMaintenance(
  filters: MaintenanceFilters,
  limit: number,
  offset: number
): Promise<{ rows: Maintenance[]; total: number }> {
  const status = filters.status ?? null
  const searchPattern = filters.search ? toSearchPattern(filters.search) : null

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM maintenance
     JOIN cars ON cars.id = maintenance.car_id
     ${MATCHES_FILTERS}`,
    [status, searchPattern]
  )

  const pageResult = await pool.query<Maintenance>(
    `${SELECT_MAINTENANCE}
     ${MATCHES_FILTERS}
     ORDER BY maintenance.start_date DESC, maintenance.id DESC
     LIMIT $3 OFFSET $4`,
    [status, searchPattern, limit, offset]
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Gets one maintenance, or null if it does not exist.
export async function findMaintenanceById(id: number): Promise<Maintenance | null> {
  const result = await pool.query<Maintenance>(`${SELECT_MAINTENANCE} WHERE maintenance.id = $1`, [id])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Stops with 409 if the car is booked on the maintenance dates.
// It locks the car first, so nobody can book it at the same moment.
async function checkCarIsNotBooked(client: PoolClient, input: MaintenanceInput): Promise<void> {
  const isOpen = input.maintenanceStatus === 'Scheduled' || input.maintenanceStatus === 'In Progress'
  if (!isOpen) return

  await client.query('SELECT id FROM cars WHERE id = $1 FOR UPDATE', [input.carId])

  const result = await client.query<{ bookingId: number }>(
    `SELECT booking_id AS "bookingId"
     FROM booking_items
     WHERE car_id = $1
       AND item_status IN ('Pending', 'Approved', 'Active')
       AND start_date < $3
       AND end_date > $2
     ORDER BY start_date
     LIMIT 1`,
    [input.carId, input.startDate, input.endDate]
  )

  if (result.rows.length > 0) {
    const { bookingId } = result.rows[0]
    throw new HttpError(409, `This car is already booked on these dates (booking #${bookingId}). Choose other dates.`)
  }
}

// Saves a new maintenance and returns its id.
export async function insertMaintenance(input: MaintenanceInput): Promise<number> {
  return withTransaction(async (client) => {
    await checkCarIsNotBooked(client, input)

    const result = await client.query<{ id: number }>(
      `INSERT INTO maintenance (car_id, start_date, end_date, description, maintenance_status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [input.carId, input.startDate, input.endDate, input.description, input.maintenanceStatus]
    )
    return result.rows[0].id
  })
}

// Updates a maintenance. Returns false if it does not exist.
export async function updateMaintenanceById(id: number, input: MaintenanceInput): Promise<boolean> {
  return withTransaction(async (client) => {
    await checkCarIsNotBooked(client, input)

    const result = await client.query(
      `UPDATE maintenance
       SET car_id = $2, start_date = $3, end_date = $4, description = $5, maintenance_status = $6
       WHERE id = $1`,
      [id, input.carId, input.startDate, input.endDate, input.description, input.maintenanceStatus]
    )
    return result.rowCount === 1
  })
}

// Deletes a maintenance. Returns false if it does not exist.
export async function deleteMaintenanceById(id: number): Promise<boolean> {
  const result = await pool.query('DELETE FROM maintenance WHERE id = $1', [id])
  return result.rowCount === 1
}

// Gets the maintenance of a car that is not finished yet.
export async function findOpenMaintenanceOfCar(carId: number): Promise<Maintenance[]> {
  const result = await pool.query<Maintenance>(
    `${SELECT_MAINTENANCE}
     WHERE maintenance.car_id = $1
       AND maintenance.maintenance_status IN ('Scheduled', 'In Progress')
     ORDER BY maintenance.start_date, maintenance.id`,
    [carId]
  )
  return result.rows
}

// Gets the bookings of a car that are not finished yet, with the customer's name.
export async function findOpenBookingsOfCar(carId: number): Promise<CarBooking[]> {
  const result = await pool.query<CarBooking>(
    `SELECT
       bookings.id AS "bookingId",
       users.full_name AS "customerName",
       booking_items.start_date AS "startDate",
       booking_items.end_date AS "endDate",
       booking_items.item_status AS "itemStatus"
     FROM booking_items
     JOIN bookings ON bookings.id = booking_items.booking_id
     JOIN users ON users.id = bookings.user_id
     WHERE booking_items.car_id = $1
       AND booking_items.item_status IN ('Pending', 'Approved', 'Active')
     ORDER BY booking_items.start_date, booking_items.id`,
    [carId]
  )
  return result.rows
}
