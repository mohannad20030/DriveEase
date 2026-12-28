import type { ReactNode } from 'react'
import type { DraftItem } from '../../types/booking'
import { calculateRentalPrice } from '../../utils/calculateRentalPrice'
import { HOLD_HOURS } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import Button from '../common/Button'

interface BookingSummaryProps {
  items: DraftItem[]
  submitting: boolean
  disabled: boolean
  onSubmit: () => void
  notice?: ReactNode
}

// Shows the price of each car, the total, and the button that sends the booking.
export default function BookingSummary({ items, submitting, disabled, onSubmit, notice }: BookingSummaryProps) {
  const lines = items.map((item) => ({ item, price: calculateRentalPrice(item, item.startDate, item.endDate, item.pickupType === 'Delivery') }))
  const total = lines.reduce((sum, l) => sum + l.price.total, 0)

  return (
    <aside className="panel summary-panel">
      <h2 className="panel-title">Summary</h2>
      <div style={{ marginTop: 18 }}>
        {lines.map(({ item, price }) => (
          <div key={item.key} className="summary-row">
            <span>
              {item.carName}
              <span className="cell-sub">{price.days} days</span>
            </span>
            <strong>{formatPrice(price.total)}</strong>
          </div>
        ))}
        <div className="summary-row summary-total">
          <span>Total</span>
          <strong>{formatPrice(total)}</strong>
        </div>
      </div>
      {notice}
      <Button block onClick={onSubmit} loading={submitting} disabled={disabled} style={{ marginTop: 20 }}>
        Submit request
      </Button>
      <p className="muted" style={{ marginTop: 14, fontSize: 13 }}>
        Every request is reviewed by our team. Your cars are held for {HOLD_HOURS} hours while you wait. You only pay after approval.
      </p>
    </aside>
  )
}
