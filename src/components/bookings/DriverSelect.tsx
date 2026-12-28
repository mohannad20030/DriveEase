import { useId } from 'react'
import { Link } from 'react-router-dom'
import type { EligibleDriver } from '../../api/companyApi'

interface DriverSelectProps {
  drivers?: EligibleDriver[] | null
  ownerId?: number
  selected: number[]
  onChange: (ids: number[]) => void
  error?: string
}

// Lets a company choose the driver of a car: the owner or one of the members.
export default function DriverSelect({ drivers, ownerId, selected, onChange, error }: DriverSelectProps) {
  const groupName = useId()
  const driverList = Array.isArray(drivers) ? drivers : []
  const owner = driverList.find((driver) => driver.userId === ownerId)
  const members = driverList.filter((driver) => driver.userId !== ownerId)
  const selectedIds = Array.isArray(selected) ? selected : []

  // Shows one person with a radio button, so only one can be chosen. A person who is not verified cannot be chosen.
  const renderOption = (driver: EligibleDriver, label: string) => {
    const isSelected = selectedIds.includes(driver.userId)
    return (
      <label
        key={driver.userId}
        className={`driver-option ${isSelected ? 'selected' : ''} ${driver.isVerified ? '' : 'disabled'}`}
        title={driver.isVerified ? undefined : 'This person is not verified yet'}
      >
        <input type="radio" name={groupName} checked={isSelected} disabled={!driver.isVerified} onChange={() => onChange([driver.userId])} />
        {label}
        {!driver.isVerified && <span className="muted"> · not verified</span>}
      </label>
    )
  }

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">Driver</span>
      <div className="driver-list">
        {owner && renderOption(owner, `I will drive (${owner.fullName})`)}
        {members.map((member) => renderOption(member, member.fullName))}
      </div>
      {owner && !owner.isVerified && (
        <p className="muted">
          To drive yourself, upload your ID and driving license in{' '}
          <Link to="/dashboard/documents" className="text-red">
            Driver documents
          </Link>
          .
        </p>
      )}
      {members.length === 0 && <p className="muted">No other drivers yet. You can invite people to your company.</p>}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
