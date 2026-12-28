import { useId, type SelectHTMLAttributes } from 'react'

export interface Option {
  value: string | number
  label: string
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: (Option | string)[]
  placeholder?: string
  error?: string
  className?: string
}

// A list to choose from, with its label and error.
export default function Select({ label, options, placeholder, error, className = '', id, ...rest }: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const select = (
    <select id={selectId} aria-invalid={Boolean(error)} aria-label={label ? undefined : placeholder} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((option) => {
        const o = typeof option === 'string' ? { value: option, label: option } : option
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        )
      })}
    </select>
  )
  if (!label) return select
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={selectId}>
        {label}
        {rest.required && <span className="text-red"> *</span>}
      </label>
      {select}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
