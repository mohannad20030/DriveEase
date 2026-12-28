import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { EMAIL_PATTERN } from '../../utils/validation'
import Button from '../common/Button'
import Input from '../common/Input'

interface InviteDriverFormProps {
  onInvite: (email: string) => Promise<void>
}

// The form where a company invites a driver by email.
export default function InviteDriverForm({ onInvite }: InviteDriverFormProps) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  // Checks the email, then sends the invitation.
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError('Enter a valid email.')
      return
    }

    setSending(true)
    try {
      await onInvite(email.trim())
      setEmail('')
    } catch (err) {
      const emailProblem = err instanceof ApiError ? err.details?.email : undefined
      setError(emailProblem ?? errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <Input
        label="Email of the driver"
        type="email"
        required
        autoComplete="off"
        placeholder="driver@example.com"
        hint="The person needs a normal DriveEase account. You can send one invitation every 3 minutes."
        value={email}
        onChange={(event) => {
          setEmail(event.target.value)
          setError('')
        }}
        error={error}
      />
      <div>
        <Button type="submit" loading={sending}>
          Send invitation
        </Button>
      </div>
    </form>
  )
}
