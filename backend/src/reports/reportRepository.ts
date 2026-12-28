import { IS_AT_STEP } from '../bookings/bookingSql.js'
import { pool } from '../db/database.js'
import { isVerifiedCustomer } from '../verification/verifiedUserSql.js'

export interface ReportTotals {
  totalRevenue: number
  activeBookings: number
  pendingBookings: number
  unpaidBookings: number
  bookingsToHandOver: number
  bookingsToReturn: number
  pendingPayments: number
  pendingVerifications: number
  totalCustomers: number
  verifiedCustomers: number
  totalCars: number
  carsRentedNow: number
  carsUnderMaintenance: number
}

export interface MonthRevenue {
  month: string
  amount: number
}

export interface StatusCount {
  status: string
  count: number
}

export interface TopCar {
  carName: string
  bookings: number
  revenue: number
}

export interface CategoryCount {
  category: string
  count: number
}

const NUMBER_OF_TOP_CARS = 5

// Gets the main numbers: revenue, bookings, payments, customers and cars.
export async function findTotals(): Promise<ReportTotals> {
  const result = await pool.query<ReportTotals>(`
    SELECT
      (SELECT COALESCE(SUM(amount), 0)::float FROM payments WHERE payment_status = 'Paid') AS "totalRevenue",
      (SELECT COUNT(*)::int FROM bookings WHERE booking_status = 'Approved') AS "activeBookings",
      (SELECT COUNT(*)::int FROM bookings WHERE booking_status = 'Pending') AS "pendingBookings",
      (SELECT COUNT(*)::int FROM bookings WHERE ${IS_AT_STEP.payment}) AS "unpaidBookings",
      (SELECT COUNT(*)::int FROM bookings WHERE ${IS_AT_STEP.handover}) AS "bookingsToHandOver",
      (SELECT COUNT(*)::int FROM bookings WHERE ${IS_AT_STEP.return}) AS "bookingsToReturn",
      (SELECT COUNT(*)::int FROM payments WHERE payment_status = 'Pending') AS "pendingPayments",
      (
        (
          SELECT COUNT(*)::int
          FROM (
            SELECT DISTINCT ON (user_id, document_type, document_side) verification_status
            FROM user_documents
            ORDER BY user_id, document_type, document_side, (verification_status = 'Approved') DESC, uploaded_at DESC, id DESC
          ) AS current_documents
          WHERE verification_status = 'Pending'
        )
        + (
          SELECT COUNT(*)::int
          FROM (
            SELECT DISTINCT ON (company_id, document_type) verification_status
            FROM company_documents
            ORDER BY company_id, document_type, (verification_status = 'Approved') DESC, uploaded_at DESC, id DESC
          ) AS current_documents
          WHERE verification_status = 'Pending'
        )
      ) AS "pendingVerifications",
      (
        SELECT COUNT(*)::int
        FROM users
        JOIN user_credentials ON user_credentials.user_id = users.id
        WHERE users.role = 'Customer'
      ) AS "totalCustomers",
      (
        SELECT COUNT(*)::int
        FROM users
        JOIN user_credentials ON user_credentials.user_id = users.id
        WHERE users.role = 'Customer' AND ${isVerifiedCustomer('users.id')}
      ) AS "verifiedCustomers",
      (SELECT COUNT(*)::int FROM cars WHERE car_status <> 'Retired') AS "totalCars",
      (
        SELECT COUNT(DISTINCT cars.id)::int
        FROM cars
        JOIN booking_items ON booking_items.car_id = cars.id
        WHERE cars.car_status <> 'Retired' AND booking_items.item_status = 'Active'
      ) AS "carsRentedNow",
      (
        SELECT COUNT(DISTINCT cars.id)::int
        FROM cars
        LEFT JOIN maintenance ON maintenance.car_id = cars.id
        WHERE cars.car_status = 'Under Maintenance'
           OR (cars.car_status <> 'Retired' AND maintenance.maintenance_status = 'In Progress')
      ) AS "carsUnderMaintenance"
  `)
  return result.rows[0]
}

// Adds up the paid payments of each month, for the last 6 months.
export async function findRevenueOfLastSixMonths(): Promise<MonthRevenue[]> {
  const result = await pool.query<MonthRevenue>(`
    WITH months AS (
      SELECT generate_series(
        date_trunc('month', NOW() AT TIME ZONE 'Asia/Beirut') - INTERVAL '5 months',
        date_trunc('month', NOW() AT TIME ZONE 'Asia/Beirut'),
        INTERVAL '1 month'
      ) AS month
    )
    SELECT
      TO_CHAR(months.month, 'Mon') AS month,
      COALESCE(SUM(payments.amount), 0)::float AS amount
    FROM months
    LEFT JOIN payments
      ON date_trunc('month', payments.created_at AT TIME ZONE 'Asia/Beirut') = months.month
      AND payments.payment_status = 'Paid'
    GROUP BY months.month
    ORDER BY months.month
  `)
  return result.rows
}

// Counts the bookings of each status.
export async function countBookingsByStatus(): Promise<StatusCount[]> {
  const result = await pool.query<StatusCount>(`
    SELECT statuses.status, COUNT(bookings.id)::int AS count
    FROM (
      VALUES (1, 'Pending'), (2, 'Approved'), (3, 'Completed'), (4, 'Rejected'), (5, 'Cancelled'), (6, 'Expired')
    ) AS statuses (position, status)
    LEFT JOIN bookings ON bookings.booking_status = statuses.status
    GROUP BY statuses.position, statuses.status
    ORDER BY statuses.position
  `)
  return result.rows
}

// Gets the 5 cars that were booked the most.
export async function findTopCars(): Promise<TopCar[]> {
  const result = await pool.query<TopCar>(
    `SELECT
       cars.brand || ' ' || cars.model AS "carName",
       COUNT(*)::int AS bookings,
       COALESCE(SUM(booking_items.item_total), 0)::float AS revenue
     FROM booking_items
     JOIN cars ON cars.id = booking_items.car_id
     WHERE booking_items.item_status IN ('Approved', 'Active', 'Completed')
     GROUP BY cars.brand, cars.model
     ORDER BY bookings DESC, revenue DESC, "carName"
     LIMIT $1`,
    [NUMBER_OF_TOP_CARS],
  )
  return result.rows
}

// Counts the cars in each category.
export async function countCarsByCategory(): Promise<CategoryCount[]> {
  const result = await pool.query<CategoryCount>(`
    SELECT COALESCE(categories.name, 'No category') AS category, COUNT(*)::int AS count
    FROM cars
    LEFT JOIN categories ON categories.id = cars.category_id
    WHERE cars.car_status <> 'Retired'
    GROUP BY categories.name
    ORDER BY count DESC, category
  `)
  return result.rows
}
