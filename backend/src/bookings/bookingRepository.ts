
import type { PoolClient } from 'pg'
import { pool, withTransaction } from '../db/database.js'
import type { CreateBookingInput } from './bookingValidation.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import {
  isCompanyVerifiedForBooking,
  isDriverEligibleForBooking,
  isUserVerifiedForBooking,
} from '../verification/verificationService.js'

const OFFICE_ADDRESS = 'DriveEase HQ, Beirut'
const DELIVERY_FEE = 25
const DAY_MS = 24 * 60 * 60 * 1000

interface CarPriceRow {
  id: number
  daily_price: string
  weekly_price: string | null
  monthly_price: string | null
}

interface CustomerProfileRow {
  customer_type: 'Individual' | 'Company'
  company_id: number | null
}

export interface BookingItemSummary {
  id: number
  carId: number
  car: string
  startDate: string
  endDate: string
  itemStatus: string
  dailyPrice: number
  itemTotal: number | null
}

export interface BookingSummary {
  id: number
  bookingStatus: string
  totalAmount: number | null
  createdAt: Date | null
  items: BookingItemSummary[]
}

export async function expireDueBookings(): Promise<{ bookingsExpired: number; itemsExpired: number }> {
  return withTransaction(async (client) => {
    const dueBookings = await client.query<{ id: number; userId: number }>(
      `SELECT id, user_id AS "userId"
       FROM bookings
       WHERE booking_status = 'Pending'
         AND hold_expires_at IS NOT NULL
         AND hold_expires_at <= NOW()
       FOR UPDATE SKIP LOCKED`,
    )

    const bookingIds = dueBookings.rows.map(({ id }) => id)
    if (bookingIds.length === 0) {
      return { bookingsExpired: 0, itemsExpired: 0 }
    }

    const expiredBookings = await client.query<{ id: number; userId: number }>(
      `UPDATE bookings
       SET booking_status = 'Expired'
       WHERE id = ANY($1::int[])
         AND booking_status = 'Pending'
         AND hold_expires_at IS NOT NULL
         AND hold_expires_at <= NOW()
       RETURNING id, user_id AS "userId"`,
      [bookingIds],
    )

    const expiredBookingIds = expiredBookings.rows.map(({ id }) => id)
    if (expiredBookingIds.length === 0) {
      return { bookingsExpired: 0, itemsExpired: 0 }
    }

    const expiredItems = await client.query(
      `UPDATE booking_items
       SET item_status = 'Expired'
       WHERE booking_id = ANY($1::int[])
         AND item_status = 'Pending'`,
      [expiredBookingIds],
    )

    for (const booking of expiredBookings.rows) {
      await notify(
        booking.userId,
        'Booking expired',
        `Your booking #${booking.id} has expired.`,
        client,
      )
    }

    return {
      bookingsExpired: expiredBookingIds.length,
      itemsExpired: expiredItems.rowCount ?? 0,
    }
  })
}

export async function findMyBookings(
  userId: number,
  limit: number,
  offset: number,
): Promise<{ rows: BookingSummary[]; total: number }> {
  const scope = `
    WHERE bookings.user_id = $1
       OR EXISTS (
         SELECT 1
         FROM company_members
         WHERE company_members.company_id = bookings.company_id
           AND company_members.user_id = $1
           AND company_members.membership_status = 'Active'
       )
  `

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM bookings ${scope}`,
    [userId],
  )

  const pageResult = await pool.query<BookingSummary>(
    `SELECT
       bookings.id,
       bookings.booking_status AS "bookingStatus",
       bookings.total_amount::float AS "totalAmount",
       bookings.created_at AS "createdAt",
       COALESCE(
         json_agg(
           json_build_object(
             'id', booking_items.id,
             'carId', booking_items.car_id,
             'car', cars.brand || ' ' || cars.model,
             'startDate', booking_items.start_date,
             'endDate', booking_items.end_date,
             'itemStatus', booking_items.item_status,
             'dailyPrice', booking_items.daily_price_snapshot::float,
             'itemTotal', booking_items.item_total::float
           ) ORDER BY booking_items.id
         ) FILTER (WHERE booking_items.id IS NOT NULL),
         '[]'::json
       ) AS items
     FROM bookings
     LEFT JOIN booking_items ON booking_items.booking_id = bookings.id
     LEFT JOIN cars ON cars.id = booking_items.car_id
     ${scope}
     GROUP BY bookings.id
     ORDER BY bookings.created_at DESC, bookings.id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

export async function cancelBookingByCreator(
  userId: number,
  bookingId: number,
): Promise<'cancelled' | 'not-found' | 'not-pending'> {
  return withTransaction(async (client) => {
    const bookingResult = await client.query<{ booking_status: string }>(
      `SELECT booking_status
       FROM bookings
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [bookingId, userId],
    )

    const booking = bookingResult.rows[0]
    if (!booking) return 'not-found'
    if (booking.booking_status !== 'Pending') return 'not-pending'

    await client.query(
      "SELECT set_config('app.booking_status_changed_by', $1, true)",
      [String(userId)],
    )
    await client.query(
      `UPDATE bookings
       SET booking_status = 'Cancelled'
       WHERE id = $1 AND user_id = $2`,
      [bookingId, userId],
    )
    await client.query(
      `UPDATE booking_items
       SET item_status = 'Cancelled'
       WHERE booking_id = $1 AND item_status = 'Pending'`,
      [bookingId],
    )

    await notify(
      userId,
      'Booking cancelled',
      `Your booking #${bookingId} has been cancelled.`,
      client,
    )

    return 'cancelled'
  })
}

function calculateRentalPrice(
  car: CarPriceRow,
  startDate: string,
  endDate: string,
  deliveryFee: number,
): number {
  const days = Math.ceil(
    (new Date(endDate).getTime() - new Date(startDate).getTime()) / DAY_MS,
  )

  let remainingDays = days
  let total = 0

  const dailyPrice = Number(car.daily_price)
  const weeklyPrice = car.weekly_price === null ? null : Number(car.weekly_price)
  const monthlyPrice = car.monthly_price === null ? null : Number(car.monthly_price)

  if (monthlyPrice !== null && monthlyPrice < dailyPrice * 30) {
    const months = Math.floor(remainingDays / 30)
    total += months * monthlyPrice
    remainingDays -= months * 30
  }

  if (weeklyPrice !== null && weeklyPrice < dailyPrice * 7) {
    const weeks = Math.floor(remainingDays / 7)
    total += weeks * weeklyPrice
    remainingDays -= weeks * 7
  }

  total += remainingDays * dailyPrice

  return Math.round((total + deliveryFee) * 100) / 100
}

async function checkCarAvailability(
  client: PoolClient,
  carId: number,
  startDate: string,
  endDate: string,
): Promise<boolean> {
  const result = await client.query<{ is_available: boolean }>(
    `SELECT
       NOT EXISTS (
         SELECT 1 FROM booking_items
         WHERE car_id = $1
           AND item_status IN ('Pending', 'Approved', 'Active')
           AND start_date < $3
           AND end_date > $2
       )
       AND NOT EXISTS (
         SELECT 1 FROM maintenance
         WHERE car_id = $1
           AND maintenance_status IN ('Scheduled', 'In Progress')
           AND start_date < $3
           AND end_date > $2
       ) AS is_available`,
    [carId, startDate, endDate],
  )

  return result.rows[0].is_available
}

export async function insertBooking(
  userId: number,
  input: CreateBookingInput,
): Promise<number> {
  return withTransaction(async (client) => {
    const customerResult = await client.query<CustomerProfileRow>(
      `SELECT customer_profiles.customer_type, companies.id AS company_id
       FROM customer_profiles
       LEFT JOIN companies
         ON companies.customer_profile_id = customer_profiles.id
       WHERE customer_profiles.user_id = $1`,
      [userId],
    )
    const customer = customerResult.rows[0]
    const companyId = customer?.company_id ?? null

    let isVerified = false
    if (customer?.customer_type === 'Company' && companyId !== null) {
      isVerified = await isCompanyVerifiedForBooking(companyId, client)
    } else if (customer?.customer_type === 'Individual') {
      isVerified = await isUserVerifiedForBooking(userId, client)
    }

    if (!isVerified) {
      throw new HttpError(403, 'Approved customer documents are required to book a car.')
    }

    const driverUserIds = [...new Set(input.items.flatMap((item) => item.driverUserIds))]
    const activeCompanyDriverIds = new Set<number>()

    if (companyId !== null) {
      const members = await client.query<{ user_id: number }>(
        `SELECT user_id
         FROM company_members
         WHERE company_id = $1
           AND user_id = ANY($2::int[])
           AND membership_status = 'Active'`,
        [companyId, driverUserIds],
      )
      for (const { user_id: memberUserId } of members.rows) {
        activeCompanyDriverIds.add(memberUserId)
      }
    }

    for (const driverUserId of driverUserIds) {
      // The company is derived from the caller's customer profile, so the caller
      // is that company's owner. Individual customers may continue to drive themselves.
      const isCompanyOwner = companyId !== null && driverUserId === userId
      const isIndividualSelf = companyId === null && driverUserId === userId
      if (!isCompanyOwner && !isIndividualSelf && !activeCompanyDriverIds.has(driverUserId)) {
        throw new HttpError(403, 'Assigned drivers must be active members of your company.')
      }

      if (!(await isDriverEligibleForBooking(driverUserId, client))) {
        throw new HttpError(403, 'Assigned drivers need an approved ID and a valid driving license.')
      }
    }

    // Lock the cars in a consistent order to avoid conflicting bookings.
    const carIds = [...new Set(input.items.map((item) => item.carId))].sort(
      (a, b) => a - b,
    )

    for (const carId of carIds) {
      const result = await client.query<CarPriceRow>(
        `SELECT id, daily_price, weekly_price, monthly_price
         FROM cars
         WHERE id = $1 AND car_status = 'Active'
         FOR UPDATE`,
        [carId],
      )

      if (result.rows.length === 0) {
        throw new HttpError(
          404,
          `Car ${carId} does not exist or is not available for booking.`,
        )
      }
    }

    const cars = new Map<number, CarPriceRow>()

    for (const carId of carIds) {
      const result = await client.query<CarPriceRow>(
        `SELECT id, daily_price, weekly_price, monthly_price
         FROM cars WHERE id = $1`,
        [carId],
      )

      cars.set(carId, result.rows[0])
    }

    // Check availability before saving anything.
    for (const item of input.items) {
      const available = await checkCarAvailability(
        client,
        item.carId,
        item.startDate,
        item.endDate,
      )

      if (!available) {
        throw new HttpError(
          409,
          `Car ${item.carId} is not available for the selected dates.`,
        )
      }
    }

    const totalAmount = input.items.reduce((sum, item) => {
      const deliveryFee = item.pickupType === 'Delivery' ? DELIVERY_FEE : 0
      const car = cars.get(item.carId)!

      return (
        sum +
        calculateRentalPrice(
          car,
          item.startDate,
          item.endDate,
          deliveryFee,
        )
      )
    }, 0)

    const bookingResult = await client.query<{ id: number }>(
      `INSERT INTO bookings (user_id, company_id, total_amount)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [userId, companyId, Math.round(totalAmount * 100) / 100],
    )

    const bookingId = bookingResult.rows[0].id

    for (const item of input.items) {
      const car = cars.get(item.carId)!
      const deliveryFee = item.pickupType === 'Delivery' ? DELIVERY_FEE : 0

      const itemTotal = calculateRentalPrice(
        car,
        item.startDate,
        item.endDate,
        deliveryFee,
      )

      const itemResult = await client.query<{ id: number }>(
        `INSERT INTO booking_items (
           booking_id, car_id, start_date, end_date,
           daily_price_snapshot, item_total
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          bookingId,
          item.carId,
          item.startDate,
          item.endDate,
          car.daily_price,
          itemTotal,
        ],
      )

      const bookingItemId = itemResult.rows[0].id

      await client.query(
        `INSERT INTO booking_locations (
           booking_item_id, pickup_type, pickup_address,
           delivery_address, delivery_status, delivery_fee
         )
         VALUES ($1, $2, $3, $4, 'Pending', $5)`,
        [
          bookingItemId,
          item.pickupType,
          item.pickupType === 'Office' ? OFFICE_ADDRESS : null,
          item.pickupType === 'Delivery' ? item.deliveryAddress!.trim() : null,
          deliveryFee,
        ],
      )

      for (const driverUserId of item.driverUserIds) {
        await client.query(
          `INSERT INTO booking_drivers (booking_item_id, driver_user_id)
           VALUES ($1, $2)`,
          [bookingItemId, driverUserId],
        )
      }
    }

    await notify(
      userId,
      'Booking submitted',
      `Your booking #${bookingId} has been submitted for review.`,
      client,
    )

    return bookingId
  })
}
