import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { USE_MOCKS, errorMessage } from '../../api/client'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import { useAuth } from '../../hooks/useAuth'
import { CATEGORY_IMAGES } from '../../utils/constants'

const DEMO = [
  ['Admin', 'admin@driveease.com', 'Admin@2026'],
  ['Customer', 'sara@example.com', 'Customer@2026'],
  ['Company', 'karim@fastlogistics.com', 'Company@2026'],
  ['Unverified', 'omar@example.com', 'Customer@2026'],
]

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Enter your email.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    if (Object.keys(next).length) return
    setLoading(true)
    try {
      const user = await login({ email, password })
      navigate(from ?? (user.role === 'Admin' ? '/admin' : '/dashboard'), { replace: true })
    } catch (err) {
      setErrors({ form: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-visual" style={{ '--auth-img': `url("${CATEGORY_IMAGES.Luxury}")` } as CSSProperties}>
        <div>
          <h2>
            Welcome
            <br />
            <span className="gradient-text">back.</span>
          </h2>
          <p>Track your bookings, payments and documents in one place.</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1>Login</h1>
          <p className="lead">Sign in to manage your rentals.</p>
          {errors.form && (
            <div className="alert alert-error" role="alert">
              {errors.form}
            </div>
          )}
          <div className="stack">
            <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
            />
            <Button type="submit" block loading={loading}>
              Login
            </Button>
          </div>
          <div className="auth-switch">
            <p> New to DriveEase? <Link to="/register">Create an account</Link> </p>
            <p> <Link to="/forgot-password">Forgot password?</Link></p>
          </div>

          {USE_MOCKS && (
            <div className="demo-accounts">
              Demo mode: try an account
              <div>
                {DEMO.map(([label, demoEmail, demoPassword]) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => {
                      setEmail(demoEmail)
                      setPassword(demoPassword)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
