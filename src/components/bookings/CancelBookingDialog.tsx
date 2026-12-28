import { useState } from 'react'
import { cancelUnpaidBooking } from '../../api/bookingApi'
import { errorMessage } from '../../api/client'
import { useToast } from '../../hooks/useToast'
import type { Booking } from '../../types/booking'
import Input from '../common/Input'
import TypeConfirmDialog from '../common/TypeConfirmDialog'

interface CancelBookingDialogProps {
  booking: Booking
  onCancelled: (booking: Booking) => void
  onClose: () => void
}

// The window where the admin cancels a booking that is not paid. The customer receives the reason.
export default function CancelBookingDialog({ booking, onCancelled, onClose }: CancelBookingDialogProps) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [loading, setLoading] = useState(false)

  // Checks the reason, then cancels the booking.
  const cancelBooking = async () => {
    if (!reason.trim()) {
      setReasonError('Tell the customer why you’re cancelling this booking.')
      return
    }
    setLoading(true)
    try {
      onCancelled(await cancelUnpaidBooking(booking.id, reason.trim()))
      toast.show(`Booking #${booking.id} cancelled.`)
      onClose()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
      setLoading(false)
    }
  }

  return (
    <TypeConfirmDialog
      title={`Cancel booking #${booking.id}?`}
      message="The cars become free for other customers, and the invoice is cancelled. You cannot undo this."
      loading={loading}
      onConfirm={cancelBooking}
      onCancel={onClose}
    >
      <Input
        label="Reason for the customer"
        multiline
        required
        autoFocus
        value={reason}
        onChange={(event) => {
          setReason(event.target.value)
          setReasonError('')
        }}
        placeholder="For example: we did not receive your payment in time."
        error={reasonError}
      />
    </TypeConfirmDialog>
  )
}
