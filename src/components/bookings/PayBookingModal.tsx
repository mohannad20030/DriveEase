import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { payBooking } from '../../api/paymentApi'
import type { Booking } from '../../types/booking'
import type { PaymentMethod } from '../../types/payment'
import { PAYMENT_METHODS } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import Button from '../common/Button'
import Modal from '../common/Modal'

const HELP: Record<PaymentMethod, string> = {
  Card: 'Paid instantly through our secure payment provider.',
  'Cash on pickup': 'Pay when you collect the car. Our team confirms it.',
  'Bank transfer': 'Transfer to our account. We confirm it within one business day.',
}

interface PayBookingModalProps {
  booking: Booking | null
  onClose: () => void
  onPaid: () => void
}

/** Card details are never typed here: with a real backend this step redirects to the payment provider. */
export default function PayBookingModal({ booking, onClose, onPaid }: PayBookingModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('Card')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const pay = async () => {
    if (!booking) return
    setLoading(true)
    setError('')
    try {
      await payBooking({ bookingId: booking.id, paymentMethod: method })
      onPaid()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={Boolean(booking)} title={`Pay booking #${booking?.id ?? ''}`} onClose={onClose}>
      {booking && (
        <div className="stack">
          <div className="summary-row summary-total" style={{ paddingTop: 0 }}>
            <span>Amount</span>
            <strong>{formatPrice(booking.totalAmount)}</strong>
          </div>
          <div className="stack" role="radiogroup" aria-label="Payment method">
            {PAYMENT_METHODS.map((m) => (
              <label key={m} className={`radio-card ${method === m ? 'selected' : ''}`}>
                <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />
                <span>
                  {m}
                  <small>{HELP[m]}</small>
                </span>
              </label>
            ))}
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="form-actions" style={{ marginTop: 6 }}>
            <Button onClick={pay} loading={loading}>
              {method === 'Card' ? `Pay ${formatPrice(booking.totalAmount)}` : 'Confirm payment method'}
            </Button>
            <Button variant="secondary" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
