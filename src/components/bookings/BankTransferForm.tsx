import { BANK_ACCOUNT } from '../../utils/constants'
import Input from '../common/Input'

interface BankTransferFormProps {
  bookingId: number
  reference: string
  error: string
  onChange: (reference: string) => void
}

// Shows our bank account, and asks for the transfer reference.
export default function BankTransferForm({ bookingId, reference, error, onChange }: BankTransferFormProps) {
  return (
    <div className="stack">
      <p className="hint">Test account: do not send real money.</p>
      <div>
        <div className="summary-row">
          <span>Bank</span>
          <strong>{BANK_ACCOUNT.bank}</strong>
        </div>
        <div className="summary-row">
          <span>Account name</span>
          <strong>{BANK_ACCOUNT.accountName}</strong>
        </div>
        <div className="summary-row">
          <span>Account number</span>
          <strong>{BANK_ACCOUNT.accountNumber}</strong>
        </div>
        <div className="summary-row">
          <span>Transfer note</span>
          <strong>Booking #{bookingId}</strong>
        </div>
      </div>
      <Input
        label="Transfer reference"
        required
        autoComplete="off"
        maxLength={30}
        placeholder="TRF-123456"
        hint="The number your bank gives you after the transfer."
        value={reference}
        onChange={(event) => onChange(event.target.value)}
        error={error}
      />
    </div>
  )
}
