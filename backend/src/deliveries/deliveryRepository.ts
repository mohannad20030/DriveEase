import type { PoolClient } from 'pg'
import { pool } from '../db/database.js'

export type PickupType = 'Office' | 'Delivery'
export type DeliveryStatus =
  | 'Pending'
  | 'Scheduled'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Picked Up'
  | 'Returned'
  | 'Cancelled'

export interface Delivery {
  id: number
  bookingItemId: number
  bookingId: number
  carName: string
  customerName: string
  startDate: Date
  endDate: Date
  pickupType: PickupType
  pickupAddress: string | null
  deliveryAddress: string | null
  deliveryStatus: DeliveryStatus
  scheduledTime: Date | null
  deliveryFee: number
  itemStatus: 'Approved' | 'Active' | 'Completed'
  isPaid: boolean
}

export interface DeliveryFilters {
  pickupType?: PickupType
  status?: DeliveryStatus
  date?: string
}

export interface DeliveryChanges {
  deliveryStatus: DeliveryStatus
  scheduledTime: string | null
  deliveryFee: number
}

const APPROVED_DELIVERIES = `
  SELECT
    booking_locations.id,
    booking_locations.booking_item_id AS "bookingItemId",
    bookings.id AS "bookingId",
    cars.brand || ' ' || cars.model AS "carName",
    users.full_name AS "customerName",
    booking_items.start_date AS "startDate",
    booking_items.end_date AS "endDate",
    booking_locations.pickup_type AS "pickupType",
    booking_locations.pickup_address AS "pickupAddress",
    booking_locations.delivery_address AS "deliveryAddress",
    booking_locations.delivery_status AS "deliveryStatus",
    booking_locations.scheduled_time AS "scheduledTime",
    booking_locations.delivery_fee::float AS "deliveryFee",
    booking_items.item_status AS "itemStatus",
    (
      EXISTS (SELECT 1 FROM invoices WHERE invoices.booking_id = bookings.id AND invoice_status = 'Paid')
      OR EXISTS (SELECT 1 FROM payments WHERE payments.booking_id = bookings.id AND payment_status = 'Paid')
    ) AS "isPaid"
  FROM booking_locations
  JOIN booking_items ON booking_items.id = booking_locations.booking_item_id
  JOIN bookings ON bookings.id = booking_items.booking_id
  JOIN cars ON cars.id = booking_items.car_id
  JOIN users ON users.id = bookings.user_id
  WHERE bookings.booking_status IN ('Approved', 'Completed')
    AND booking_items.item_status IN ('Approved', 'Active', 'Completed')
`

const DAY_IN_LEBANON = `(COALESCE("scheduledTime", "startDate") AT TIME ZONE 'Asia/Beirut')::date`

const MATCHES_FILTERS = `
  WHERE ($1::text IS NULL OR "pickupType" = $1)
    AND ($2::text IS NULL OR "deliveryStatus" = $2)
    AND ($3::date IS NULL OR ${DAY_IN_LEBANON} = $3)
`

const FINISHED_LAST = `("itemStatus" = 'Completed' OR "deliveryStatus" = 'Cancelled')`

// Gets one page of pickups and deliveries that match the filters. The finished ones come last.
export async function findDeliveries(
  filters: DeliveryFilters,
  limit: number,
  offset: number,
): Promise<{ rows: Delivery[]; total: number }> {
  const filterValues = [filters.pickupType ?? null, filters.status ?? null, filters.date ?? null]

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (${APPROVED_DELIVERIES}) AS deliveries ${MATCHES_FILTERS}`,
    filterValues,
  )

  const pageResult = await pool.query<Delivery>(
    `SELECT * FROM (${APPROVED_DELIVERIES}) AS deliveries
     ${MATCHES_FILTERS}
     ORDER BY ${FINISHED_LAST}, COALESCE("scheduledTime", "startDate"), id
     LIMIT $4 OFFSET $5`,
    [...filterValues, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Gets one pickup or delivery of an approved booking, or null if it does not exist.
export async function findDeliveryById(client: PoolClient, deliveryId: number): Promise<Delivery | null> {
  const result = await client.query<Delivery>(`${APPROVED_DELIVERIES} AND booking_locations.id = $1`, [deliveryId])

  if (result.rows.length === 0) return null
  return result.rows[0]
}

// Saves the new status, time and fee.
export async function updateDelivery(
  client: PoolClient,
  deliveryId: number,
  changes: DeliveryChanges,
): Promise<void> {
  await client.query(
    `UPDATE booking_locations
     SET delivery_status = $2, scheduled_time = $3, delivery_fee = $4
     WHERE id = $1`,
    [deliveryId, changes.deliveryStatus, changes.scheduledTime, changes.deliveryFee],
  )
}

// Checks if the booking has a paid invoice or a paid payment.
export async function bookingIsPaid(client: PoolClient, bookingId: number): Promise<boolean> {
  const result = await client.query<{ isPaid: boolean }>(
    `SELECT
       EXISTS (SELECT 1 FROM invoices WHERE booking_id = $1 AND invoice_status = 'Paid')
       OR EXISTS (SELECT 1 FROM payments WHERE booking_id = $1 AND payment_status = 'Paid')
       AS "isPaid"`,
    [bookingId],
  )
  return result.rows[0].isPaid
}

// Adds the fee difference to the car, the booking, the unpaid invoice and the waiting payment.
export async function addToBookingTotals(client: PoolClient, delivery: Delivery, amount: number): Promise<void> {
  await client.query('UPDATE booking_items SET item_total = item_total + $2 WHERE id = $1', [
    delivery.bookingItemId,
    amount,
  ])
  await client.query('UPDATE bookings SET total_amount = total_amount + $2 WHERE id = $1', [
    delivery.bookingId,
    amount,
  ])
  await client.query(
    `UPDATE invoices SET total_amount = total_amount + $2
     WHERE booking_id = $1 AND invoice_status = 'Unpaid'`,
    [delivery.bookingId, amount],
  )
  await client.query(
    `UPDATE payments SET amount = amount + $2
     WHERE booking_id = $1 AND payment_status = 'Pending'`,
    [delivery.bookingId, amount],
  )
}
