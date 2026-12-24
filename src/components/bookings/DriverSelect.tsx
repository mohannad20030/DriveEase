import type { EligibleDriver } from '../../api/companyApi'

interface DriverSelectProps {
  drivers?: EligibleDriver[] | null
  selected: number[]
  onChange: (ids: number[]) => void
  error?: string
}

/** Only verified drivers can be picked; the rest are shown greyed out so the manager knows who still needs verification. */
export default function DriverSelect({ drivers, selected, onChange, error }: DriverSelectProps) {
  const driverList = Array.isArray(drivers) ? drivers : []
  const selectedIds = Array.isArray(selected) ? selected : []

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">Drivers</span>
      {driverList.length === 0 && <p className="muted">No drivers found.</p>}
      <div className="driver-list">
        {driverList.map((d) => {
          const isSelected = selectedIds.includes(d.userId)
          return (
            <label
              key={d.userId}
              className={`driver-option ${isSelected ? 'selected' : ''} ${d.isVerified ? '' : 'disabled'}`}
              title={d.isVerified ? undefined : 'This person is not verified yet'}
            >
              <input
                type="checkbox"
                checked={isSelected}
                disabled={!d.isVerified}
                onChange={() =>
                  onChange(
                    isSelected
                      ? selectedIds.filter((id) => id !== d.userId)
                      : [...selectedIds, d.userId],
                  )
                }
              />
              {d.fullName}
              {!d.isVerified && <span className="muted"> · not verified</span>}
            </label>
          )
        })}
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}