import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'
import { FROM_BOOKINGS, IS_AT_STEP, MATCHES_FILTERS, PENDING_FIRST, SELECT_BOOKINGS, type BookingDetails, type BookingFilters, type BookingStatus, type ItemStatus, type ReviewDecision, } from './bookingSql.js'

// Gets one page of bookings that match the filters, with the pending ones first.
export async function findBookings(
  filters: BookingFilters,
  limit: number,
  offset: number,
): Promise<{ rows: BookingDetails[]; total: number }> {
  const isAtStep = filters.step ? `AND ${IS_AT_STEP[filters.step]}` : ''
  const filterValues = [filters.search ? toSearchPattern(filters.search) : null, filters.status ?? null]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${FROM_BOOKINGS} ${MATCHES_FILTERS} ${isAtStep}`,
    filterValues,
  )

  const pageResult = await pool.query<BookingDetails>(
    `${SELECT_BOOKINGS} ${FROM_BOOKINGS} ${MATCHES_FILTERS} ${isAtStep}
     ORDER BY ${PENDING_FIRST}, bookings.created_at DESC, bookings.id DESC
     LIMIT $3 OFFSET $4`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Gets one booking with all its details, or null if it does not exist.
export async function findBookingById(bookingId: number): Promise<BookingDetails | null> {
  const result = await pool.query<BookingDetails>(`${SELECT_BOOKINGS} ${FROM_BOOKINGS} WHERE bookings.id = $1`, [
    bookingId,
  ])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Checks if this user is a driver in this booking.
export async function isDriverOfBooking(bookingId: number, userId: number): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM booking_drivers
     JOIN booking_items ON booking_items.id = booking_drivers.booking_item_id
     WHERE booking_items.booking_id = $1 AND booking_drivers.driver_user_id = $2`,
    [bookingId, userId],
  )
  return result.rows.length > 0
}

// Locks the booking, so two admins cannot change it at the same time, and returns its status.
export async function lockBooking(
  client: PoolClient,
  bookingId: number,
): Promise<{ bookingStatus: BookingStatus; holdIsOver: boolean; userId: number } | null> {
  const result = await client.query<{ bookingStatus: BookingStatus; holdIsOver: boolean; userId: number }>(
    `SELECT
       booking_status AS "bookingStatus",
       COALESCE(hold_expires_at <= NOW(), false) AS "holdIsOver",
       user_id AS "userId"
     FROM bookings
     WHERE id = $1
     FOR UPDATE`,
    [bookingId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Returns the names of the cars that are not free: retired or inactive, already booked, or in maintenance.
export async function findUnavailableCars(client: PoolClient, bookingId: number): Promise<string[]> {
  const result = await client.query<{ carName: string }>(
    `SELECT DISTINCT cars.brand || ' ' || cars.model AS "carName"
     FROM booking_items
     JOIN cars ON cars.id = booking_items.car_id
     WHERE booking_items.booking_id = $1
       AND booking_items.item_status = 'Pending'
       AND (
         cars.car_status IN ('Inactive', 'Retired')
         OR EXISTS (
           SELECT 1 FROM booking_items AS other_items
           WHERE other_items.car_id = booking_items.car_id
             AND other_items.id <> booking_items.id
             AND other_items.item_status IN ('Pending', 'Approved', 'Active')
             AND other_items.start_date < booking_items.end_date
             AND other_items.end_date > booking_items.start_date
         )
         OR EXISTS (
           SELECT 1 FROM maintenance
           WHERE maintenance.car_id = booking_items.car_id
             AND maintenance.maintenance_status IN ('Scheduled', 'In Progress')
             AND maintenance.start_date < booking_items.end_date
             AND maintenance.end_date > booking_items.start_date
         )
       )
     ORDER BY "carName"`,
    [bookingId],
  )
  return result.rows.map((row) => row.carName)
}

// Tells the database which admin makes the change, so it can be saved in the status history.
export async function rememberWhoChangesTheStatus(client: PoolClient, adminId: number): Promise<void> {
  await client.query("SELECT set_config('app.booking_status_changed_by', $1, true)", [String(adminId)])
}

// Saves the decision of the admin on the booking and on its pending cars.
export async function saveReview(
  client: PoolClient,
  bookingId: number,
  adminId: number,
  decision: ReviewDecision,
  notes: string | null,
): Promise<void> {
  await client.query(
    `UPDATE bookings
     SET booking_status = $2, reviewed_by = $3, reviewed_at = NOW(), admin_notes = $4
     WHERE id = $1`,
    [bookingId, decision, adminId, notes],
  )
  await client.query(
    `UPDATE booking_items SET item_status = $2
     WHERE booking_id = $1 AND item_status = 'Pending'`,
    [bookingId, decision],
  )
}

// Checks if the customer already received a car of this booking.
export async function bookingHasHandedOverCar(client: PoolClient, bookingId: number): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM booking_items WHERE booking_id = $1 AND item_status IN ('Active', 'Completed')`,
    [bookingId],
  )
  return result.rows.length > 0
}

// Cancels the booking with its cars, pickups, waiting payment and unpaid invoice.
export async function cancelApprovedBooking(client: PoolClient, bookingId: number, reason: string): Promise<void> {
  await client.query(`UPDATE bookings SET booking_status = 'Cancelled', admin_notes = $2 WHERE id = $1`, [
    bookingId,
    reason,
  ])
  await client.query(
    `UPDATE booking_items SET item_status = 'Cancelled'
     WHERE booking_id = $1 AND item_status = 'Approved'`,
    [bookingId],
  )
  await client.query(
    `UPDATE booking_locations SET delivery_status = 'Cancelled'
     WHERE booking_item_id IN (SELECT id FROM booking_items WHERE booking_id = $1)`,
    [bookingId],
  )
  await client.query(
    `UPDATE payments SET payment_status = 'Failed'
     WHERE booking_id = $1 AND payment_status = 'Pending'`,
    [bookingId],
  )
  await client.query(
    `UPDATE invoices SET invoice_status = 'Cancelled'
     WHERE booking_id = $1 AND invoice_status = 'Unpaid'`,
    [bookingId],
  )
}

// Finds which booking a booked car belongs to.
export async function findBookingIdOfItem(client: PoolClient, itemId: number): Promise<number | null> {
  const result = await client.query<{ bookingId: number }>(
    'SELECT booking_id AS "bookingId" FROM booking_items WHERE id = $1',
    [itemId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].bookingId
}

// Gets the customer who booked this car, and the name of the car, for the notification.
export async function findCustomerAndCar(
  client: PoolClient,
  itemId: number,
): Promise<{ customerId: number; carName: string }> {
  const result = await client.query<{ customerId: number; carName: string }>(
    `SELECT bookings.user_id AS "customerId", cars.brand || ' ' || cars.model AS "carName"
     FROM booking_items
     JOIN bookings ON bookings.id = booking_items.booking_id
     JOIN cars ON cars.id = booking_items.car_id
     WHERE booking_items.id = $1`,
    [itemId],
  )
  return result.rows[0]
}

// Gets the current status of one booked car.
export async function findItemStatus(client: PoolClient, itemId: number): Promise<ItemStatus> {
  const result = await client.query<{ itemStatus: ItemStatus }>(
    'SELECT item_status AS "itemStatus" FROM booking_items WHERE id = $1',
    [itemId],
  )
  return result.rows[0].itemStatus
}

// Changes the status of one booked car.
export async function updateItemStatus(client: PoolClient, itemId: number, newStatus: ItemStatus): Promise<void> {
  await client.query('UPDATE booking_items SET item_status = $2 WHERE id = $1', [itemId, newStatus])
}

// Marks the car as Picked Up (from the office) or Delivered (to the customer).
export async function markCarAsHandedOver(client: PoolClient, itemId: number): Promise<void> {
  await client.query(
    `UPDATE booking_locations
     SET delivery_status = CASE WHEN pickup_type = 'Office' THEN 'Picked Up' ELSE 'Delivered' END
     WHERE booking_item_id = $1`,
    [itemId],
  )
}

// Marks the car as returned.
export async function markCarAsReturned(client: PoolClient, itemId: number): Promise<void> {
  await client.query(`UPDATE booking_locations SET delivery_status = 'Returned' WHERE booking_item_id = $1`, [itemId])
}

// Marks the booking as Completed when no car is still out. Returns the customer id, or null if it is not
// completed.
export async function completeBookingWhenAllCarsAreBack(
  client: PoolClient,
  bookingId: number,
): Promise<number | null> {
  const result = await client.query<{ userId: number }>(
    `UPDATE bookings SET booking_status = 'Completed'
     WHERE id = $1
       AND booking_status <> 'Completed'
       AND NOT EXISTS (
         SELECT 1 FROM booking_items
         WHERE booking_id = $1 AND item_status IN ('Pending', 'Approved', 'Active')
       )
     RETURNING user_id AS "userId"`,
    [bookingId],
  )
  return result.rows[0]?.userId ?? null
}
