import type { EligibleDriver } from '../../api/companyApi'

interface DriverSelectProps {
  drivers: EligibleDriver[]
  selected: number[]
  onChange: (ids: number[]) => void
  error?: string
}

/** Only verified drivers can be picked; the rest are shown greyed out so the manager knows who still needs verification. */
export default function DriverSelect({ drivers, selected, onChange, error }: DriverSelectProps) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">Drivers</span>
      <div className="driver-list">
        {drivers.map((d) => {
          const isSelected = selected.includes(d.userId)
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
                onChange={() => onChange(isSelected ? selected.filter((id) => id !== d.userId) : [...selected, d.userId])}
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
