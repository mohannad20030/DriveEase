import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { payBooking } from '../../api/paymentApi'
import type { PaymentMethod } from '../../types/payment'
import { EMPTY_CARD, findCardErrors, type CardDetails, type CardErrors } from '../../utils/cardValidation'
import { PAYMENT_METHODS } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import { transferReferenceProblem } from '../../utils/validation'
import Button from '../common/Button'
import Modal from '../common/Modal'
import BankTransferForm from './BankTransferForm'
import CardForm from './CardForm'

const HELP: Record<PaymentMethod, string> = {
  Card: 'Test payment: it is marked as paid at once, and no real card is charged.',
  'Cash on pickup': 'Pay when you collect the car. Our team confirms it.',
  'Bank transfer': 'Transfer to our account and give us the reference. We confirm it within one business day.',
}

interface PayBookingModalProps {
  booking: { id: number; totalAmount: number } | null
  onClose: () => void
  onPaid: () => void
}

// The window where the customer chooses how to pay for a booking.
export default function PayBookingModal({ booking, onClose, onPaid }: PayBookingModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('Card')
  const [card, setCard] = useState<CardDetails>(EMPTY_CARD)
  const [cardErrors, setCardErrors] = useState<CardErrors>({})
  const [transferReference, setTransferReference] = useState('')
  const [transferError, setTransferError] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Clears the card and the bank transfer forms.
  const clearForms = () => {
    setCard(EMPTY_CARD)
    setCardErrors({})
    setTransferReference('')
    setTransferError('')
  }

  // Clears everything and closes the window.
  const close = () => {
    clearForms()
    setError('')
    onClose()
  }

  // Saves what the customer types in the card form, and removes the old errors.
  const changeCard = (changes: Partial<CardDetails>) => {
    setCard({ ...card, ...changes })
    setCardErrors({})
  }

  // Saves the transfer reference, and removes the old error.
  const changeTransferReference = (reference: string) => {
    setTransferReference(reference)
    setTransferError('')
  }

  // Checks the form, then sends the payment. The card details stay in the browser.
  const pay = async () => {
    if (!booking) return

    if (method === 'Card') {
      const errors = findCardErrors(card)
      setCardErrors(errors)
      if (Object.keys(errors).length > 0) return
    }

    if (method === 'Bank transfer') {
      const problem = transferReferenceProblem(transferReference)
      setTransferError(problem ?? '')
      if (problem) return
    }

    setLoading(true)
    setError('')
    try {
      await payBooking({
        bookingId: booking.id,
        paymentMethod: method,
        transferReference: method === 'Bank transfer' ? transferReference.trim() : undefined,
      })
      clearForms()
      onPaid()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={Boolean(booking)} title={`Pay booking #${booking?.id ?? ''}`} onClose={close}>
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
          {method === 'Card' && <CardForm card={card} errors={cardErrors} onChange={changeCard} />}
          {method === 'Bank transfer' && (
            <BankTransferForm
              bookingId={booking.id}
              reference={transferReference}
              error={transferError}
              onChange={changeTransferReference}
            />
          )}
          {error && <p className="field-error">{error}</p>}
          <div className="form-actions" style={{ marginTop: 6 }}>
            <Button onClick={pay} loading={loading}>
              {method === 'Card' ? `Pay ${formatPrice(booking.totalAmount)}` : 'Confirm payment method'}
            </Button>
            <Button variant="secondary" onClick={close} disabled={loading}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
