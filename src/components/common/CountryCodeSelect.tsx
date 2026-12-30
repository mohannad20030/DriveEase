import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { COUNTRIES, searchCountries, type CountryCode } from '../../utils/phone'
import Flag from './Flag'

interface CountryCodeSelectProps {
  value: CountryCode
  onChange: (country: CountryCode) => void
}

// The button with the flag and the country code. It opens a list where the user can search.
export default function CountryCodeSelect({ value, onChange }: CountryCodeSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const selected = COUNTRIES.find((country) => country.code === value)!
  const results = searchCountries(search)

  // Closes the list when the user clicks outside it.
  useEffect(() => {
    if (!isOpen) return
    const closeIfOutside = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeIfOutside)
    return () => document.removeEventListener('pointerdown', closeIfOutside)
  }, [isOpen])

  // Opens or closes the list, with an empty search.
  const toggle = () => {
    setSearch('')
    setIsOpen((open) => !open)
  }

  // Chooses a country and closes the list.
  const choose = (country: CountryCode) => {
    onChange(country)
    setIsOpen(false)
    buttonRef.current?.focus()
  }

  // Enter chooses the first result, and Escape closes the list.
  const onSearchKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (results.length > 0) choose(results[0].code)
    }
    if (event.key === 'Escape') {
      setIsOpen(false)
      buttonRef.current?.focus()
    }
  }

  return (
    <div className="country-select" ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        className="country-button"
        aria-expanded={isOpen}
        aria-label={`Country code: ${selected.name} ${selected.callingCode}`}
        onClick={toggle}
      >
        <Flag country={selected.code} />
        <span>{selected.callingCode}</span>
      </button>

      {isOpen && (
        <div className="country-list">
          <input
            type="text"
            autoFocus
            aria-label="Search for a country"
            placeholder="Search country or code"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={onSearchKey}
          />
          <ul>
            {results.map((country) => (
              <li key={country.code}>
                <button type="button" className={country.code === value ? 'selected' : ''} onClick={() => choose(country.code)}>
                  <Flag country={country.code} />
                  <span>{country.name}</span>
                  <span className="muted">{country.callingCode}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="muted no-country">No country found</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
