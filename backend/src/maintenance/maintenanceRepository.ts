
import { pool } from '../db/database.js'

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
          AND item_status IN ('Pending', 'Approved')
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
