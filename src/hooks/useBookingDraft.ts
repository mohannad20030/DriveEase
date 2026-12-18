import { useContext } from 'react'
import { BookingDraftContext, type BookingDraftValue } from '../context/BookingDraftContext'

export function useBookingDraft(): BookingDraftValue {
  const value = useContext(BookingDraftContext)
  if (!value) throw new Error('useBookingDraft must be used inside <BookingDraftProvider>.')
  return value
}
