import type { Booking } from '../types/booking'

// Tells the admin what to do next with a booking.
export function getNextStep(booking: Booking): string {
  if (booking.bookingStatus === 'Pending') return 'Approve or reject'
  if (booking.bookingStatus !== 'Approved') return '—'

  if (!booking.isPaid) {
    return booking.pendingPayment ? 'Confirm the payment' : 'Waiting for the customer to pay'
  }
  if (booking.items.some((item) => item.itemStatus === 'Approved')) return 'Hand over the car'
  return 'Waiting for the car to come back'
}
