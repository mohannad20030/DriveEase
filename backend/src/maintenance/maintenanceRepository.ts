
import { pool } from '../db/database.js'

export interface BusyRange {
  startDate: string
  endDate: string
  reason: 'Booked' | 'Maintenance'
}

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
