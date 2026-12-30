import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { deleteAccount } from '../../api/userApi'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'

// The part of the profile where a customer deletes their account.
export default function DeleteAccount() {
  const { logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  // Closes the window and clears the password.
  const close = () => {
    setIsOpen(false)
    setPassword('')
    setError('')
  }

  // Deletes the account, then logs the user out.
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password) {
      setError('Enter your password.')
      return
    }

    setDeleting(true)
    try {
      await deleteAccount(password)
      await logout()
      navigate('/')
      toast.show('Your account was deleted.')
    } catch (err) {
      const wrongPassword = err instanceof ApiError ? err.details?.currentPassword : undefined
      setError(wrongPassword ?? errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className="panel">
        <h2 className="panel-title">Delete account</h2>
        <p className="muted">
          This deletes your account and everything in it for good: your profile, documents, company, bookings, payments, invoices
          and reviews.
        </p>
        <div className="form-actions">
          <Button variant="white" size="sm" onClick={() => setIsOpen(true)}>
            Delete my account
          </Button>
        </div>
      </section>

      <Modal open={isOpen} title="Delete your account?" onClose={close}>
        <form onSubmit={submit} className="stack" noValidate>
          <p className="muted">You cannot undo this. Enter your password to confirm.</p>
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setError('')
            }}
            error={error}
          />
          <div className="form-actions" style={{ marginTop: 0 }}>
            <Button type="submit" variant="danger" loading={deleting}>
              Delete forever
            </Button>
            <Button variant="secondary" onClick={close} disabled={deleting}>
              Keep my account
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}
