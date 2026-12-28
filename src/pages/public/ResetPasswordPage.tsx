import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../../api/authApi'
import { errorMessage } from '../../api/client'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import { CATEGORY_IMAGES } from '../../utils/constants'
import { passwordProblem } from '../../utils/validation'

interface FieldErrors {
  newPassword?: string
  confirmPassword?: string
}

// The page where the user chooses a new password.
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  // Checks both passwords, then saves the new one.
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    const errors: FieldErrors = {}
    const problem = passwordProblem(newPassword)
    if (problem) errors.newPassword = problem
    if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords don’t match.'
    setFieldErrors(errors)
    if (errors.newPassword || errors.confirmPassword) return

    setLoading(true)
    try {
      await resetPassword({ token, newPassword })
      setDone(true)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  let card
  if (!token) {
    card = (
      <div className="auth-card">
        <h1>Invalid link</h1>
        <div className="alert alert-error" role="alert">
          This password reset link is missing its token or is broken.
        </div>
        <Link to="/forgot-password" className="btn btn-primary btn-block">
          Request a new link
        </Link>
      </div>
    )
  } else if (done) {
    card = (
      <div className="auth-card">
        <h1>Password updated</h1>
        <div className="alert alert-success" role="status">
          Your password has been reset. You can now log in with your new password.
        </div>
        <Link to="/login" className="btn btn-primary btn-block">
          Go to login
        </Link>
      </div>
    )
  } else {
    card = (
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>New password</h1>
        <p className="lead">Choose a new password for your account.</p>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <div className="stack">
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value)
              setFieldErrors({ ...fieldErrors, newPassword: undefined })
            }}
            error={fieldErrors.newPassword}
            hint="8+ characters with letters and numbers"
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value)
              setFieldErrors({ ...fieldErrors, confirmPassword: undefined })
            }}
            error={fieldErrors.confirmPassword}
          />
          <Button type="submit" block loading={loading}>
            Reset password
          </Button>
        </div>
        <p className="auth-switch">
          Link expired? <Link to="/forgot-password">Request a new one</Link>
        </p>
      </form>
    )
  }

  return (
    <div className="auth-page">
      <div className="auth-visual" style={{ '--auth-img': `url("${CATEGORY_IMAGES.Electric}")` } as CSSProperties}>
        <div>
          <h2>
            Fresh
            <br />
            <span className="gradient-text">start.</span>
          </h2>
          <p>Pick a strong password you haven't used before.</p>
        </div>
      </div>
      <div className="auth-form-wrap">{card}</div>
    </div>
  )
}
