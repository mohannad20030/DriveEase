import type { EligibleDriver } from '../../api/companyApi'

interface DriverSelectProps {
  drivers?: EligibleDriver[] | null
  selected: number[]
  onChange: (ids: number[]) => void
  error?: string
}

// Lets the customer choose the drivers of a car.
export default function DriverSelect({ drivers, selected, onChange, error }: DriverSelectProps) {
  const driverList = Array.isArray(drivers) ? drivers : []
  const selectedIds = Array.isArray(selected) ? selected : []

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">Drivers</span>
      {driverList.length === 0 && <p className="muted">No drivers yet. People have to join your company first.</p>}
      <div className="driver-list">
        {driverList.map((driver) => {
          const isSelected = selectedIds.includes(driver.userId)
          return (
            <label
              key={driver.userId}
              className={`driver-option ${isSelected ? 'selected' : ''} ${driver.isVerified ? '' : 'disabled'}`}
              title={driver.isVerified ? undefined : 'This person is not verified yet'}
            >
              <input
                type="checkbox"
                checked={isSelected}
                disabled={!driver.isVerified}
                onChange={() =>
                  onChange(
                    isSelected
                      ? selectedIds.filter((id) => id !== driver.userId)
                      : [...selectedIds, driver.userId],
                  )
                }
              />
              {driver.fullName}
              {!driver.isVerified && <span className="muted"> · not verified</span>}
            </label>
          )
        })}
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
