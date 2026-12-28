import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../../api/authApi'
import { errorMessage } from '../../api/client'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import { CATEGORY_IMAGES } from '../../utils/constants'
import { EMAIL_PATTERN } from '../../utils/validation'

// The page where the user asks for a reset link.
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [formError, setFormError] = useState('')
  const [sentMessage, setSentMessage] = useState('')
  const [loading, setLoading] = useState(false)

  // Saves the email, and removes the old error.
  const changeEmail = (value: string) => {
    setEmail(value)
    setEmailError('')
  }

  // Checks the email, then asks for the reset link.
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    if (!EMAIL_PATTERN.test(email.trim())) {
      setEmailError('Enter a valid email.')
      return
    }

    setLoading(true)
    try {
      const result = await forgotPassword({ email })
      setSentMessage(result.message)
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-visual" style={{ '--auth-img': `url("${CATEGORY_IMAGES.Electric}")` } as CSSProperties}>
        <div>
          <h2>
            Locked
            <br />
            <span className="gradient-text">out?</span>
          </h2>
          <p>It happens. We'll email you a secure link to choose a new password.</p>
        </div>
      </div>

      <div className="auth-form-wrap">
        {sentMessage ? (
          <div className="auth-card">
            <h1>Check your email</h1>
            <div className="alert alert-success" role="status">
              {sentMessage}
            </div>
            <p className="lead">The link works only once and for a limited time. If you don't see the email, check your spam folder.</p>
            <Link to="/login" className="btn btn-primary btn-block">
              Back to login
            </Link>
            <p className="auth-switch">
              Didn't get it?{' '}
              <button type="button" onClick={() => setSentMessage('')}>
                Send it again
              </button>
            </p>
          </div>
        ) : (
          <form className="auth-card" onSubmit={submit} noValidate>
            <h1>Forgot password</h1>
            <p className="lead">Enter your account email and we'll send you a link to reset your password.</p>
            {formError && (
              <div className="alert alert-error" role="alert">
                {formError}
              </div>
            )}
            <div className="stack">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => changeEmail(event.target.value)}
                error={emailError}
              />
              <Button type="submit" block loading={loading}>
                Send reset link
              </Button>
            </div>
            <p className="auth-switch">
              Remembered it? <Link to="/login">Back to login</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
