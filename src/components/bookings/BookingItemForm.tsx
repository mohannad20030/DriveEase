import { fileUrl } from '../../api/client'
import type { EligibleDriver } from '../../api/companyApi'
import type { Availability } from '../../types/car'
import type { DraftItem } from '../../types/booking'
import { calculateRentalPrice } from '../../utils/calculateRentalPrice'
import { FALLBACK_CAR_IMAGE } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import { toDateTimeInput } from '../../utils/formatDate'
import Input from '../common/Input'
import DriverSelect from './DriverSelect'
import LocationForm from './LocationForm'

interface BookingItemFormProps {
  item: DraftItem
  index: number
  drivers: EligibleDriver[]
  ownerId?: number
  selfDriverName?: string
  availability?: Availability | 'checking'
  errors: Record<string, string>
  onChange: (changes: Partial<DraftItem>) => void
  onRemove: () => void
}

// The form of one car in the booking: dates, pickup or delivery, and the driver. Only a company can choose the driver.
export default function BookingItemForm({ item, index, drivers, ownerId, selfDriverName, availability, errors, onChange, onRemove }: BookingItemFormProps) {
  const price = calculateRentalPrice(item, item.startDate, item.endDate, item.pickupType === 'Delivery')
  const minStart = toDateTimeInput(new Date())

  return (
    <article className="booking-item">
      <img src={fileUrl(item.carImage) ?? FALLBACK_CAR_IMAGE} alt={item.carName} onError={(e) => (e.currentTarget.src = FALLBACK_CAR_IMAGE)} />
      <div className="stack">
        <div className="row-between">
          <div>
            <span className="muted">Car {index + 1}</span>
            <h3>{item.carName}</h3>
          </div>
          <button type="button" className="icon-btn danger" onClick={onRemove}>
            Remove
          </button>
        </div>

        <div className="form-grid">
          <Input
            label="Start"
            type="datetime-local"
            required
            min={minStart}
            value={item.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
            error={errors.startDate}
          />
          <Input
            label="End"
            type="datetime-local"
            required
            min={item.startDate || minStart}
            value={item.endDate}
            onChange={(e) => onChange({ endDate: e.target.value })}
            error={errors.endDate}
          />
        </div>

        {availability === 'checking' && <p className="muted">Checking availability…</p>}
        {availability && availability !== 'checking' && (
          <p className={`availability-result ${availability.available ? '' : 'unavailable'}`}>
            {availability.available ? 'Available for these dates.' : availability.reason}
          </p>
        )}

        <LocationForm
          name={`pickup-${item.key}`}
          pickupType={item.pickupType}
          deliveryAddress={item.deliveryAddress}
          onChange={onChange}
          error={errors.deliveryAddress}
        />

        {selfDriverName ? (
          <div className="field">
            <span className="field-label">Driver</span>
            <p className="self-driver">{selfDriverName} (you drive this car yourself)</p>
          </div>
        ) : (
          <DriverSelect drivers={drivers} ownerId={ownerId} selected={item.driverUserIds} onChange={(ids) => onChange({ driverUserIds: ids })} error={errors.drivers} />
        )}

        <div className="row-between">
          <span className="muted">
            {price.days} day{price.days === 1 ? '' : 's'}
            {price.months > 0 && ` · ${price.months} month rate`}
            {price.weeks > 0 && ` · ${price.weeks} week rate`}
            {price.deliveryFee > 0 && ` · delivery ${formatPrice(price.deliveryFee)}`}
          </span>
          <strong className="car-price" style={{ margin: 0, fontSize: 28 }}>
            {formatPrice(price.total)}
          </strong>
        </div>
      </div>
    </article>
  )
}
