import { pool, withTransaction } from '../db/database.js'
import { notify } from '../notifications/notificationService.js'
import { FROM_BOOKINGS, SELECT_BOOKINGS, type BookingDetails, type BookingStatus } from './bookingSql.js'

const IS_MY_BOOKING = `
  WHERE (
      bookings.user_id = $1
      OR EXISTS (
        SELECT 1
        FROM booking_drivers
        JOIN booking_items ON booking_items.id = booking_drivers.booking_item_id
        WHERE booking_items.booking_id = bookings.id AND booking_drivers.driver_user_id = $1
      )
    )
    AND ($2::text IS NULL OR bookings.booking_status = $2)
`

// Expires the pending bookings that waited too long, and notifies their customers.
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

// Gets one page of bookings that the user made or drives in.
export async function findMyBookings(
  userId: number,
  status: BookingStatus | null,
  limit: number,
  offset: number,
): Promise<{ rows: BookingDetails[]; total: number }> {
  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM bookings ${IS_MY_BOOKING}`,
    [userId, status],
  )

  const pageResult = await pool.query<BookingDetails>(
    `${SELECT_BOOKINGS} ${FROM_BOOKINGS} ${IS_MY_BOOKING}
     ORDER BY bookings.created_at DESC, bookings.id DESC
     LIMIT $3 OFFSET $4`,
    [userId, status, limit, offset],
  )

  return { rows: pageResult.rows, total: countResult.rows[0].total }
}

// Cancels a booking, only if it belongs to this user and is still pending.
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
