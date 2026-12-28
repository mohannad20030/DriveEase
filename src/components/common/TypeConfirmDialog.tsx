import { useState, type FormEvent, type ReactNode } from 'react'
import Button from './Button'
import Input from './Input'
import Modal from './Modal'

const WORD_TO_TYPE = 'confirm'

interface TypeConfirmDialogProps {
  title: string
  message: string
  loading: boolean
  children?: ReactNode
  onConfirm: () => void
  onCancel: () => void
}

// A window for important actions. The button works only after typing "confirm".
export default function TypeConfirmDialog({ title, message, loading, children, onConfirm, onCancel }: TypeConfirmDialogProps) {
  const [text, setText] = useState('')
  const isTyped = text.trim().toLowerCase() === WORD_TO_TYPE

  // Runs the action if the word is correct.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (isTyped && !loading) onConfirm()
  }

  return (
    <Modal open title={title} onClose={onCancel}>
      <form onSubmit={submit} className="stack" noValidate>
        <p className="muted">{message}</p>
        {children}
        <Input
          label={`Type "${WORD_TO_TYPE}" to continue`}
          autoFocus={!children}
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="form-actions" style={{ marginTop: 0 }}>
          <Button type="submit" disabled={!isTyped} loading={loading}>
            Confirm
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Go back
          </Button>
        </div>
      </form>
    </Modal>
  )
}
