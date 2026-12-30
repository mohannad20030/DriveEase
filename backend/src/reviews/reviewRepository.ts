import { pool } from '../db/database.js'
import type { ReviewInput } from './reviewValidation.js'

export interface Review {
  id: number
  customerName: string
  rating: number
  comment: string | null
  createdAt: Date
}

export interface RentedCar {
  userId: number
  itemStatus: string
}

// Everyone can see the reviews, so we show only the first name and the first letter of the last name.
const SHORT_NAME = `
  CASE
    WHEN users.account_status = 'Deactivated' OR users.full_name NOT LIKE '% %' THEN users.full_name
    ELSE split_part(users.full_name, ' ', 1) || ' ' || left(split_part(users.full_name, ' ', -1), 1) || '.'
  END`

// Gets one page of the reviews of a car, the newest first, and counts them all.
export async function findReviewsOfCar(carId: number, limit: number, offset: number): Promise<{ rows: Review[]; total: number }> {
  const reviews = await pool.query<Review>(
    `SELECT
       reviews.id,
       ${SHORT_NAME} AS "customerName",
       reviews.rating,
       reviews.comment,
       reviews.created_at AS "createdAt"
     FROM reviews
     JOIN booking_items ON booking_items.id = reviews.booking_item_id
     JOIN bookings ON bookings.id = booking_items.booking_id
     JOIN users ON users.id = bookings.user_id
     WHERE booking_items.car_id = $1
     ORDER BY reviews.created_at DESC, reviews.id DESC
     LIMIT $2 OFFSET $3`,
    [carId, limit, offset],
  )

  const count = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM reviews
     JOIN booking_items ON booking_items.id = reviews.booking_item_id
     WHERE booking_items.car_id = $1`,
    [carId],
  )
  return { rows: reviews.rows, total: count.rows[0].total }
}

// Gets who rented this car and its status, or null if this rental does not exist.
export async function findRentedCar(bookingItemId: number): Promise<RentedCar | null> {
  const result = await pool.query<RentedCar>(
    `SELECT bookings.user_id AS "userId", booking_items.item_status AS "itemStatus"
     FROM booking_items
     JOIN bookings ON bookings.id = booking_items.booking_id
     WHERE booking_items.id = $1`,
    [bookingItemId],
  )
  return result.rows[0] ?? null
}

// Saves a new review and returns its id.
export async function insertReview(review: ReviewInput): Promise<number> {
  const result = await pool.query<{ id: number }>(
    'INSERT INTO reviews (booking_item_id, rating, comment) VALUES ($1, $2, $3) RETURNING id',
    [review.bookingItemId, review.rating, review.comment],
  )
  return result.rows[0].id
}

// Gets the id of the customer who wrote the review, or null if the review does not exist.
export async function findReviewOwner(reviewId: number): Promise<number | null> {
  const result = await pool.query<{ userId: number }>(
    `SELECT bookings.user_id AS "userId"
     FROM reviews
     JOIN booking_items ON booking_items.id = reviews.booking_item_id
     JOIN bookings ON bookings.id = booking_items.booking_id
     WHERE reviews.id = $1`,
    [reviewId],
  )
  return result.rows[0]?.userId ?? null
}

// Deletes a review.
export async function deleteReviewById(reviewId: number): Promise<void> {
  await pool.query('DELETE FROM reviews WHERE id = $1', [reviewId])
}
