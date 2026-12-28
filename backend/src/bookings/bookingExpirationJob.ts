import { expireOverdueBookings } from './bookingService.js'

const CHECK_INTERVAL_MS = 60_000

// Looks for expired bookings every minute. Returns a function that stops it.
export function startBookingExpirationJob(): () => Promise<void> {
  let stopped = false
  let running: Promise<void> | null = null

  // Expires the late bookings, but never runs twice at the same time.
  const run = (): Promise<void> => {
    if (stopped) return Promise.resolve()
    if (running) return running

    running = expireOverdueBookings()
      .then(({ bookingsExpired }) => {
        if (bookingsExpired > 0) {
          console.info(`Expired ${bookingsExpired} overdue booking(s).`)
        }
      })
      .catch((error: unknown) => {
        console.error('Failed to expire overdue bookings.', error)
      })
      .finally(() => {
        running = null
      })

    return running
  }

  const timer = setInterval(() => {
    void run()
  }, CHECK_INTERVAL_MS)
  void run()

  return async () => {
    stopped = true
    clearInterval(timer)
    await running
  }
}
