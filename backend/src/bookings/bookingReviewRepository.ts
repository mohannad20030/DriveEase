import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'
import { toSearchPattern } from '../utils/search.js'

export type BookingStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'Expired' | 'Completed'
export type ItemStatus = BookingStatus | 'Active'
export type BookingStep = 'approval' | 'payment' | 'handover' | 'return'
export type ReviewDecision = 'Approved' | 'Rejected'

export interface BookingItemDetails {
  id: number
  bookingId: number
  carId: number
  carName: string
  carImage: string | null
  startDate: string
  endDate: string
  dailyPriceSnapshot: number
  itemStatus: ItemStatus
  itemTotal: number | null
  location: {
    id: number
    bookingItemId: number
    pickupType: 'Office' | 'Delivery'
    pickupAddress: string | null
    deliveryAddress: string | null
    deliveryStatus: string
    scheduledTime: string | null
    deliveryFee: number
  } | null
  drivers: { id: number; driverUserId: number; fullName: string }[]
}

export interface BookingDetails {
  id: number
  userId: number
  customerName: string
  customerEmail: string | null
  companyId: number | null
  companyName: string | null
  bookingStatus: BookingStatus
  totalAmount: number | null
  createdAt: Date
  holdExpiresAt: Date | null
  reviewedBy: number | null
  reviewedAt: Date | null
  adminNotes: string | null
  isPaid: boolean
  hasPendingPayment: boolean
  pendingPayment: { id: number; paymentMethod: string | null } | null
  items: BookingItemDetails[]
}

export interface BookingFilters {
  search?: string
  status?: BookingStatus
  step?: BookingStep
}

const CAR_IMAGE = `(
  SELECT image_url FROM car_images
  WHERE car_images.car_id = cars.id
  ORDER BY is_primary DESC, car_images.id
  LIMIT 1
)`

const LOCATION = `(
  SELECT json_build_object(
    'id', booking_locations.id,
    'bookingItemId', booking_locations.booking_item_id,
    'pickupType', booking_locations.pickup_type,
    'pickupAddress', booking_locations.pickup_address,
    'deliveryAddress', booking_locations.delivery_address,
    'deliveryStatus', booking_locations.delivery_status,
    'scheduledTime', booking_locations.scheduled_time,
    'deliveryFee', booking_locations.delivery_fee::float
  )
  FROM booking_locations
  WHERE booking_locations.booking_item_id = booking_items.id
)`

const DRIVERS = `(
  SELECT COALESCE(json_agg(
    json_build_object(
      'id', booking_drivers.id,
      'driverUserId', drivers.id,
      'fullName', drivers.full_name
    ) ORDER BY booking_drivers.id
  ), '[]'::json)
  FROM booking_drivers
  JOIN users AS drivers ON drivers.id = booking_drivers.driver_user_id
  WHERE booking_drivers.booking_item_id = booking_items.id
)`

const ITEMS = `(
  SELECT COALESCE(json_agg(
    json_build_object(
      'id', booking_items.id,
      'bookingId', booking_items.booking_id,
      'carId', cars.id,
      'carName', cars.brand || ' ' || cars.model,
      'carImage', ${CAR_IMAGE},
      'startDate', booking_items.start_date,
      'endDate', booking_items.end_date,
      'dailyPriceSnapshot', booking_items.daily_price_snapshot::float,
      'itemStatus', booking_items.item_status,
      'itemTotal', booking_items.item_total::float,
      'location', ${LOCATION},
      'drivers', ${DRIVERS}
    ) ORDER BY booking_items.id
  ), '[]'::json)
  FROM booking_items
  JOIN cars ON cars.id = booking_items.car_id
  WHERE booking_items.booking_id = bookings.id
)`

const IS_PAID = `(
  EXISTS (SELECT 1 FROM payments WHERE payments.booking_id = bookings.id AND payment_status = 'Paid')
  OR EXISTS (SELECT 1 FROM invoices WHERE invoices.booking_id = bookings.id AND invoice_status = 'Paid')
)`

const HAS_PENDING_PAYMENT = `EXISTS (
  SELECT 1 FROM payments WHERE payments.booking_id = bookings.id AND payment_status = 'Pending'
)`

const PENDING_PAYMENT = `(
  SELECT json_build_object('id', payments.id, 'paymentMethod', payments.payment_method)
  FROM payments
  WHERE payments.booking_id = bookings.id AND payment_status = 'Pending'
  ORDER BY payments.id DESC
  LIMIT 1
)`

const hasCar = (itemStatus: ItemStatus) => `EXISTS (
  SELECT 1 FROM booking_items
  WHERE booking_items.booking_id = bookings.id AND booking_items.item_status = '${itemStatus}'
)`

export const IS_AT_STEP: Record<BookingStep, string> = {
  approval: `bookings.booking_status = 'Pending'`,
  payment: `(bookings.booking_status = 'Approved' AND NOT ${IS_PAID})`,
  handover: `(bookings.booking_status = 'Approved' AND ${IS_PAID} AND ${hasCar('Approved')})`,
  return: `(bookings.booking_status = 'Approved' AND ${hasCar('Active')})`,
}

export const SELECT_BOOKINGS = `
  SELECT
    bookings.id,
    bookings.user_id AS "userId",
    users.full_name AS "customerName",
    user_credentials.email AS "customerEmail",
    bookings.company_id AS "companyId",
    companies.company_name AS "companyName",
    bookings.booking_status AS "bookingStatus",
    bookings.total_amount::float AS "totalAmount",
    bookings.created_at AS "createdAt",
    bookings.hold_expires_at AS "holdExpiresAt",
    bookings.reviewed_by AS "reviewedBy",
    bookings.reviewed_at AS "reviewedAt",
    bookings.admin_notes AS "adminNotes",
    ${IS_PAID} AS "isPaid",
    ${HAS_PENDING_PAYMENT} AS "hasPendingPayment",
    ${PENDING_PAYMENT} AS "pendingPayment",
    ${ITEMS} AS items
`

export const FROM_BOOKINGS = `
  FROM bookings
  JOIN users ON users.id = bookings.user_id
  LEFT JOIN user_credentials ON user_credentials.user_id = users.id
  LEFT JOIN companies ON companies.id = bookings.company_id
`

const MATCHES_FILTERS = `
  WHERE (
      $1::text IS NULL
      OR users.full_name ILIKE $1
      OR companies.company_name ILIKE $1
      OR '#' || bookings.id ILIKE $1
      OR EXISTS (
        SELECT 1
        FROM booking_items
        JOIN cars ON cars.id = booking_items.car_id
        WHERE booking_items.booking_id = bookings.id
          AND cars.brand || ' ' || cars.model ILIKE $1
      )
    )
    AND ($2::text IS NULL OR bookings.booking_status = $2)
`

const PENDING_FIRST = `bookings.booking_status <> 'Pending'`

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

export async function findBookingById(bookingId: number): Promise<BookingDetails | null> {
  const result = await pool.query<BookingDetails>(`${SELECT_BOOKINGS} ${FROM_BOOKINGS} WHERE bookings.id = $1`, [
    bookingId,
  ])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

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

export async function rememberWhoChangesTheStatus(client: PoolClient, adminId: number): Promise<void> {
  await client.query("SELECT set_config('app.booking_status_changed_by', $1, true)", [String(adminId)])
}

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

export async function findBookingIdOfItem(client: PoolClient, itemId: number): Promise<number | null> {
  const result = await client.query<{ bookingId: number }>(
    'SELECT booking_id AS "bookingId" FROM booking_items WHERE id = $1',
    [itemId],
  )

  if (result.rows.length === 0) return null
  return result.rows[0].bookingId
}

export async function findItemStatus(client: PoolClient, itemId: number): Promise<ItemStatus> {
  const result = await client.query<{ itemStatus: ItemStatus }>(
    'SELECT item_status AS "itemStatus" FROM booking_items WHERE id = $1',
    [itemId],
  )
  return result.rows[0].itemStatus
}

export async function updateItemStatus(client: PoolClient, itemId: number, newStatus: ItemStatus): Promise<void> {
  await client.query('UPDATE booking_items SET item_status = $2 WHERE id = $1', [itemId, newStatus])
}

export async function markCarAsHandedOver(client: PoolClient, itemId: number): Promise<void> {
  await client.query(
    `UPDATE booking_locations
     SET delivery_status = CASE WHEN pickup_type = 'Office' THEN 'Picked Up' ELSE 'Delivered' END
     WHERE booking_item_id = $1`,
    [itemId],
  )
}

export async function markCarAsReturned(client: PoolClient, itemId: number): Promise<void> {
  await client.query(`UPDATE booking_locations SET delivery_status = 'Returned' WHERE booking_item_id = $1`, [itemId])
}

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
