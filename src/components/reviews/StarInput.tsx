const STAR_LABELS = ['Very bad', 'Bad', 'OK', 'Good', 'Excellent']

interface StarInputProps {
  value: number
  onChange: (rating: number) => void
  error?: string
}

// The 5 stars that the customer clicks to choose a rating. The arrow keys work too.
export default function StarInput({ value, onChange, error }: StarInputProps) {
  return (
    <fieldset className="star-input">
      <legend className="field-label">
        Your rating<span className="text-red"> *</span>
      </legend>
      <div className="star-input-row">
        {STAR_LABELS.map((label, index) => {
          const rating = index + 1
          return (
            <label key={rating} className={rating <= value ? 'full' : ''}>
              <input
                type="radio"
                name="rating"
                className="sr-only"
                value={rating}
                checked={value === rating}
                onChange={() => onChange(rating)}
                aria-label={`${rating} out of 5: ${label}`}
              />
              <span aria-hidden="true">★</span>
            </label>
          )
        })}
        <span className="muted">{value > 0 ? STAR_LABELS[value - 1] : 'Choose the stars'}</span>
      </div>
      {error && <span className="field-error">{error}</span>}
    </fieldset>
  )
}
