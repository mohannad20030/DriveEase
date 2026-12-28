import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'

interface BaseProps {
  label: string
  error?: string
  hint?: string
  className?: string
}

type InputProps = BaseProps & InputHTMLAttributes<HTMLInputElement> & { multiline?: false }
type TextareaProps = BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement> & { multiline: true }

// A text field with its label, hint and error. Required fields get a red star.
export default function Input(props: InputProps | TextareaProps) {
  const generatedId = useId()
  const id = props.id ?? generatedId
  const { label, error, hint, className = '' } = props
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  const a11y = { id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy }

  let control
  if (props.multiline) {
    const { label: _l, error: _e, hint: _h, className: _c, multiline: _m, ...rest } = props
    void [_l, _e, _h, _c, _m]
    control = <textarea {...rest} {...a11y} />
  } else {
    const { label: _l, error: _e, hint: _h, className: _c, multiline: _m, ...rest } = props
    void [_l, _e, _h, _c, _m]
    control = <input {...rest} {...a11y} />
  }

  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={id}>
        {label}
        {props.required && <span className="text-red"> *</span>}
      </label>
      {control}
      {error ? (
        <span id={`${id}-error`} className="field-error">
          {error}
        </span>
      ) : (
        hint && (
          <span id={`${id}-hint`} className="hint">
            {hint}
          </span>
        )
      )}
    </div>
  )
}
