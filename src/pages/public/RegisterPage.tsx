import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PhoneInput from '../../components/common/PhoneInput'
import { useAuth } from '../../hooks/useAuth'
import type { CustomerType } from '../../types/user'
import { CATEGORY_IMAGES } from '../../utils/constants'
import { isPhoneCorrect } from '../../utils/phone'
import { EMAIL_PATTERN, fullNameProblem, passwordProblem } from '../../utils/validation'

// The page where a new customer creates an account.
export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [type, setType] = useState<CustomerType>('Individual')
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
    companyName: '',
    registrationNumber: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  // Saves what the user types in one field, and removes its error.
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: '' }))
  }

  // Checks the form and creates the account, then opens the documents page.
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const nameProblem = fullNameProblem(form.fullName)
    if (nameProblem) next.fullName = nameProblem
    if (!EMAIL_PATTERN.test(form.email)) next.email = 'Enter a valid email.'
    if (form.phone && !isPhoneCorrect(form.phone)) next.phone = 'Enter a valid phone number.'
    const pw = passwordProblem(form.password)
    if (pw) next.password = pw
    if (form.confirm !== form.password) next.confirm = 'Passwords don’t match.'
    if (type === 'Company' && form.companyName.trim().length < 2) next.companyName = 'Enter your company name.'
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      await register({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
        customerType: type,
        companyName: type === 'Company' ? form.companyName : undefined,
        registrationNumber: type === 'Company' ? form.registrationNumber : undefined,
      })
      navigate(type === 'Company' ? '/dashboard/company' : '/dashboard/documents', { replace: true })
    } catch (err) {
      setErrors(err instanceof ApiError && err.details ? { ...err.details, form: err.message } : { form: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-visual" style={{ '--auth-img': `url("${CATEGORY_IMAGES.SUV}")` } as CSSProperties}>
        <div>
          <h2>
            Start
            <br />
            <span className="gradient-text">driving.</span>
          </h2>
          <p>Create your account, upload your documents, and book as soon as we verify you.</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1>Register</h1>
          <p className="lead">Are you renting for yourself or for a company?</p>
          <div className="segmented" role="radiogroup" aria-label="Account type">
            {(['Individual', 'Company'] as CustomerType[]).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? 'active' : ''} onClick={() => setType(t)}>
                {t}
              </button>
            ))}
          </div>
          {errors.form && (
            <div className="alert alert-error" role="alert">
              {errors.form}
            </div>
          )}
          <div className="stack">
            {type === 'Company' && (
              <div className="form-grid">
                <Input label="Company name" required value={form.companyName} onChange={set('companyName')} error={errors.companyName} />
                <Input label="Registration no." value={form.registrationNumber} onChange={set('registrationNumber')} />
              </div>
            )}
            <Input
              label={type === 'Company' ? 'Manager full name' : 'Full name'}
              required
              autoComplete="name"
              value={form.fullName}
              onChange={set('fullName')}
              error={errors.fullName}
            />
            <div className="form-grid">
              <Input label="Email" required type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
              <PhoneInput label="Phone" value={form.phone} onChange={(phone) => set('phone')({ target: { value: phone } })} error={errors.phone} />
              <Input
                label="Password"
                required
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={set('password')}
                error={errors.password}
                hint="8+ characters with letters and numbers"
              />
              <Input label="Confirm password" required type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
            </div>
            <Button type="submit" block loading={loading}>
              Create account
            </Button>
          </div>
          <p className="auth-switch">
            Already have an account? <Link to="/login">Login</Link>
          </p>
        </form>
      </div>
    </div>
  )
}
