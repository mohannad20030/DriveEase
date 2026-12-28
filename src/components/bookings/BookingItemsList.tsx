import { fileUrl } from '../../api/client'
import type { ReactNode } from 'react'
import type { Booking, BookingItem } from '../../types/booking'
import { FALLBACK_CAR_IMAGE } from '../../utils/constants'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'
import StatusBadge from '../common/StatusBadge'

interface BookingItemsListProps {
  booking: Booking
  /** Extra controls per car, e.g. admin buttons to mark a car as handed over or returned. */
  renderActions?: (item: BookingItem) => ReactNode
}

// Shows the cars of a booking.
export default function BookingItemsList({ booking, renderActions }: BookingItemsListProps) {
  return (
    <div className="stack">
      {booking.items.map((i) => (
        <article key={i.id} className="booking-item">
          <img src={fileUrl(i.carImage) ?? FALLBACK_CAR_IMAGE} alt={i.carName} />
          <div className="stack" style={{ gap: 10 }}>
            <div className="row-between">
              <h3>{i.carName}</h3>
              <StatusBadge status={i.itemStatus} />
            </div>
            <div className="car-details" style={{ marginBottom: 0 }}>
              <p>From: {formatDateTime(i.startDate)}</p>
              <p>To: {formatDateTime(i.endDate)}</p>
              <p>
                {i.location?.pickupType === 'Delivery' ? `Delivery to ${i.location.deliveryAddress}` : `Pickup at ${i.location?.pickupAddress ?? 'our office'}`}
              </p>
              <p>
                {i.location?.pickupType === 'Delivery' ? 'Delivery' : 'Pickup'}: {i.location?.deliveryStatus ?? 'Pending'}
                {i.location?.scheduledTime ? ` · ${formatDateTime(i.location.scheduledTime)}` : ''}
              </p>
              <p>Drivers: {i.drivers.map((d) => d.fullName).join(', ') || '—'}</p>
              <p>
                {formatPrice(i.dailyPriceSnapshot)}/day
                {i.location?.deliveryFee ? ` + ${formatPrice(i.location.deliveryFee)} delivery` : ''}
              </p>
            </div>
            <div className="row-between">
              <div className="table-actions">{renderActions?.(i)}</div>
              <strong className="car-price" style={{ margin: 0, fontSize: 26 }}>
                {formatPrice(i.itemTotal)}
              </strong>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
