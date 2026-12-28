import { useContext } from 'react'
import { BookingDraftContext, type BookingDraftValue } from '../context/BookingDraftContext'

// Gives a component the booking that the customer is preparing.
export function useBookingDraft(): BookingDraftValue {
  const value = useContext(BookingDraftContext)
  if (!value) throw new Error('useBookingDraft must be used inside <BookingDraftProvider>.')
  return value
}
