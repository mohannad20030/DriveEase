import { formatCardNumber, formatCvv, formatExpiry, type CardDetails, type CardErrors, } from '../../utils/cardValidation'
import Input from '../common/Input'

interface CardFormProps {
  card: CardDetails
  errors: CardErrors
  onChange: (changes: Partial<CardDetails>) => void
}

// The form for the card details.
export default function CardForm({ card, errors, onChange }: CardFormProps) {
  return (
    <div className="stack">
      <p className="hint">
        Test payment: do not use a real card. Use 4242 4242 4242 4242, any future date and any 3 digits.
      </p>
      <Input
        label="Card number"
        required
        inputMode="numeric"
        autoComplete="off"
        placeholder="1234 1234 1234 1234"
        value={card.number}
        onChange={(event) => onChange({ number: formatCardNumber(event.target.value) })}
        error={errors.number}
      />
      <Input
        label="Name on card"
        required
        autoComplete="off"
        maxLength={100}
        value={card.holderName}
        onChange={(event) => onChange({ holderName: event.target.value })}
        error={errors.holderName}
      />
      <div className="form-grid">
        <Input
          label="Expiry date"
          required
          inputMode="numeric"
          autoComplete="off"
          placeholder="MM/YY"
          value={card.expiry}
          onChange={(event) => onChange({ expiry: formatExpiry(event.target.value) })}
          error={errors.expiry}
        />
        <Input
          label="CVV"
          required
          type="password"
          inputMode="numeric"
          autoComplete="off"
          placeholder="123"
          value={card.cvv}
          onChange={(event) => onChange({ cvv: formatCvv(event.target.value) })}
          error={errors.cvv}
        />
      </div>
    </div>
  )
}
