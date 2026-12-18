import type { Booking } from '../../types/booking'

const STEPS = ['Submitted', 'Approved', 'Paid', 'Completed'] as const

/** Submitted → Approved → Paid → Completed, or a stopped timeline for rejected, cancelled and expired bookings. */
export default function BookingStatusTimeline({ booking }: { booking: Booking }) {
  const failed = ['Rejected', 'Cancelled', 'Expired'].includes(booking.bookingStatus)
  let reached = 0
  if (booking.bookingStatus === 'Approved') reached = booking.isPaid ? 2 : 1
  if (booking.bookingStatus === 'Completed') reached = 3

  const steps = failed ? ['Submitted', booking.bookingStatus] : STEPS

  return (
    <div className="timeline" aria-label={`Booking status: ${booking.bookingStatus}`}>
      {steps.map((step, index) => {
        const state = failed
          ? index === 0
            ? 'done'
            : 'failed current'
          : index < reached
            ? 'done'
            : index === reached
              ? 'current'
              : ''
        return (
          <div key={step} className={`timeline-step ${state}`}>
            <span className="timeline-dot" aria-hidden="true" />
            <span>{step}</span>
          </div>
        )
      })}
    </div>
  )
}
