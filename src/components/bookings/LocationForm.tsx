import type { PickupType } from '../../types/booking'
import { DELIVERY_FEE } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import Input from '../common/Input'

interface LocationFormProps {
  pickupType: PickupType
  deliveryAddress: string
  onChange: (changes: { pickupType?: PickupType; deliveryAddress?: string }) => void
  error?: string
  name: string
}

// Lets the customer choose office pickup or delivery.
export default function LocationForm({ pickupType, deliveryAddress, onChange, error, name }: LocationFormProps) {
  return (
    <div className="stack">
      <div className="radio-cards" role="radiogroup" aria-label="Pickup or delivery">
        <label className={`radio-card ${pickupType === 'Office' ? 'selected' : ''}`}>
          <input type="radio" name={name} checked={pickupType === 'Office'} onChange={() => onChange({ pickupType: 'Office' })} />
          <span>
            Office pickup
            <small>DriveEase HQ, Beirut · free</small>
          </span>
        </label>
        <label className={`radio-card ${pickupType === 'Delivery' ? 'selected' : ''}`}>
          <input type="radio" name={name} checked={pickupType === 'Delivery'} onChange={() => onChange({ pickupType: 'Delivery' })} />
          <span>
            Delivery
            <small>To your address · {formatPrice(DELIVERY_FEE)}</small>
          </span>
        </label>
      </div>
      {pickupType === 'Delivery' && (
        <Input
          label="Delivery address"
          required
          value={deliveryAddress}
          onChange={(e) => onChange({ deliveryAddress: e.target.value })}
          placeholder="Street, building, city"
          error={error}
        />
      )}
    </div>
  )
}
