import { useId, useState } from 'react'
import { isPhoneCorrect, joinPhone, splitPhone, type PhoneParts } from '../../utils/phone'
import CountryCodeSelect from './CountryCodeSelect'

interface PhoneInputProps {
  label: string
  value: string
  onChange: (phone: string) => void
  error?: string
}

// The country code and the phone number, side by side. The form gets them together, for example +96170123456.
export default function PhoneInput({ label, value, onChange, error }: PhoneInputProps) {
  const id = useId()
  const [parts, setParts] = useState(() => splitPhone(value))

  // Saves the change and sends the full phone to the form.
  const change = (newParts: PhoneParts) => {
    setParts(newParts)
    onChange(joinPhone(newParts))
  }

  // If the user types or pastes a number with its country code, we also choose the country.
  const changeNumber = (number: string) => {
    const hasCountryCode = number.trim().startsWith('+')
    change(hasCountryCode && isPhoneCorrect(number) ? splitPhone(number) : { ...parts, number })
  }

  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="phone-row">
        <CountryCodeSelect value={parts.country} onChange={(country) => change({ ...parts, country })} />
        <input
          id={id}
          type="tel"
          autoComplete="tel"
          value={parts.number}
          onChange={(event) => changeNumber(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </div>
      {error && (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      )}
    </div>
  )
}
