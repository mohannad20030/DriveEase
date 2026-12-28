import type { PoolClient } from 'pg'
import { findCompanyDrivers } from '../companies/memberRepository.js'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { isCompanyVerifiedForBooking, isUserVerified } from '../verification/verificationService.js'
import { calculateRentalPrice, type CarPrice } from './bookingPrice.js'
import type { CreateBookingInput } from './bookingValidation.js'

const OFFICE_ADDRESS = 'DriveEase HQ, Beirut'
const DELIVERY_FEE = 25
const HOLD_HOURS = 24

type BookingItemInput = CreateBookingInput['items'][number]

interface BookingItemWithPrice extends BookingItemInput {
  dailyPrice: string
  deliveryFee: number
  itemTotal: number
}

// Checks everything, then saves the booking with its cars and drivers in one transaction.
export async function insertBooking(userId: number, input: CreateBookingInput): Promise<number> {
  return withTransaction(async (client) => {
    const companyId = await checkCustomerCanBook(client, userId)
    await checkDrivers(client, userId, companyId, input.items)

    const cars = await lockCars(client, input.items)
    await checkCarsAreFree(client, input.items)

    const items = input.items.map((item) => addPrice(item, cars.get(item.carId)!))
    const bookingId = await saveBooking(client, userId, companyId, items)
    for (const item of items) {
      await saveBookingItem(client, bookingId, item)
    }

    await notify(userId, 'Booking submitted', `Your booking #${bookingId} has been submitted for review.`, client)
    return bookingId
  })
}

// Checks that the documents are approved, and returns the company id if it is a company.
async function checkCustomerCanBook(client: PoolClient, userId: number): Promise<number | null> {
  const result = await client.query<{ customer_type: 'Individual' | 'Company'; company_id: number | null }>(
    `SELECT customer_profiles.customer_type, companies.id AS company_id
     FROM customer_profiles
     LEFT JOIN companies ON companies.customer_profile_id = customer_profiles.id
     WHERE customer_profiles.user_id = $1`,
    [userId],
  )
  const customer = result.rows[0]
  const companyId = customer?.company_id ?? null

  let isVerified = false
  if (customer?.customer_type === 'Company' && companyId !== null) {
    isVerified = await isCompanyVerifiedForBooking(companyId, client)
  } else if (customer?.customer_type === 'Individual') {
    isVerified = await isUserVerified(userId, client)
  }

  if (!isVerified) {
    throw new HttpError(403, 'Your documents must be approved before you can book a car.')
  }
  return companyId
}

// Checks the drivers: one person can only drive alone, and a company can only choose its owner or its
// members, with approved documents.
async function checkDrivers(
  client: PoolClient,
  userId: number,
  companyId: number | null,
  items: BookingItemInput[],
): Promise<void> {
  const chosenDriverIds = [...new Set(items.flatMap((item) => item.driverUserIds))]

  if (companyId === null) {
    const isDrivingAlone = chosenDriverIds.every((driverId) => driverId === userId)
    if (!isDrivingAlone) {
      throw new HttpError(403, 'You can only choose yourself as the driver.')
    }
    return
  }

  const companyDrivers = await findCompanyDrivers(companyId, client)

  for (const driverId of chosenDriverIds) {
    const driver = companyDrivers.find((companyDriver) => companyDriver.userId === driverId)

    if (!driver) {
      throw new HttpError(403, 'You can only choose yourself or a member of your company as the driver.')
    }
    if (!driver.isVerified) {
      throw new HttpError(403, `${driver.fullName} needs an approved ID and both sides of the driving license approved.`)
    }
  }
}

// Locks the cars, so nobody else can book them now, and gets their prices.
async function lockCars(client: PoolClient, items: BookingItemInput[]): Promise<Map<number, CarPrice>> {
  const carIds = [...new Set(items.map((item) => item.carId))]
  const carIdsInOrder = carIds.sort((first, second) => first - second)
  const cars = new Map<number, CarPrice>()

  for (const carId of carIdsInOrder) {
    const result = await client.query<CarPrice>(
      `SELECT daily_price, weekly_price, monthly_price
       FROM cars
       WHERE id = $1 AND car_status = 'Active'
       FOR UPDATE`,
      [carId],
    )

    if (result.rows.length === 0) {
      throw new HttpError(404, `Car ${carId} does not exist or is not available for booking.`)
    }
    cars.set(carId, result.rows[0])
  }

  return cars
}

// Stops with 409 if one of the cars is not free.
async function checkCarsAreFree(client: PoolClient, items: BookingItemInput[]): Promise<void> {
  for (const item of items) {
    if (!(await isCarFree(client, item))) {
      throw new HttpError(409, `Car ${item.carId} is not available for the selected dates.`)
    }
  }
}

// Checks that no booking and no maintenance overlaps with these dates.
async function isCarFree(client: PoolClient, item: BookingItemInput): Promise<boolean> {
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
    [item.carId, item.startDate, item.endDate],
  )

  return result.rows[0].is_available
}

// Adds the delivery fee and the total price to a chosen car.
function addPrice(item: BookingItemInput, car: CarPrice): BookingItemWithPrice {
  const deliveryFee = item.pickupType === 'Delivery' ? DELIVERY_FEE : 0

  return {
    ...item,
    dailyPrice: car.daily_price,
    deliveryFee,
    itemTotal: calculateRentalPrice(car, item.startDate, item.endDate, deliveryFee),
  }
}

// Saves the booking. The admin has 24 hours to review it.
async function saveBooking(
  client: PoolClient,
  userId: number,
  companyId: number | null,
  items: BookingItemWithPrice[],
): Promise<number> {
  const totalAmount = items.reduce((sum, item) => sum + item.itemTotal, 0)

  const result = await client.query<{ id: number }>(
    `INSERT INTO bookings (user_id, company_id, total_amount, hold_expires_at)
     VALUES ($1, $2, $3, NOW() + make_interval(hours => $4))
     RETURNING id`,
    [userId, companyId, Math.round(totalAmount * 100) / 100, HOLD_HOURS],
  )
  return result.rows[0].id
}

// Saves one car of the booking, with its pickup or delivery and its drivers.
async function saveBookingItem(client: PoolClient, bookingId: number, item: BookingItemWithPrice): Promise<void> {
  const result = await client.query<{ id: number }>(
    `INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot, item_total)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [bookingId, item.carId, item.startDate, item.endDate, item.dailyPrice, item.itemTotal],
  )
  const bookingItemId = result.rows[0].id

  const isDelivery = item.pickupType === 'Delivery'
  await client.query(
    `INSERT INTO booking_locations (
       booking_item_id, pickup_type, pickup_address, delivery_address, delivery_status, delivery_fee
     )
     VALUES ($1, $2, $3, $4, 'Pending', $5)`,
    [
      bookingItemId,
      item.pickupType,
      isDelivery ? null : OFFICE_ADDRESS,
      isDelivery ? item.deliveryAddress!.trim() : null,
      item.deliveryFee,
    ],
  )

  for (const driverUserId of item.driverUserIds) {
    await client.query('INSERT INTO booking_drivers (booking_item_id, driver_user_id) VALUES ($1, $2)', [
      bookingItemId,
      driverUserId,
    ])
  }
}
