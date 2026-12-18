import { useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../../api/client'
import { changePassword, updateProfile } from '../../api/userApi'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import { initials } from '../../components/layout/Sidebar'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { formatDate } from '../../utils/formatDate'
import { PHONE_PATTERN, passwordProblem } from '../../utils/validation'

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: user?.fullName ?? '', phone: user?.phone ?? '', profileImageUrl: user?.profileImageUrl ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({})
  const [pwSaving, setPwSaving] = useState(false)

  if (!user) return null

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.fullName.trim().length < 3) next.fullName = 'Enter your full name.'
    if (form.phone && !PHONE_PATTERN.test(form.phone)) next.phone = 'Enter a valid phone number.'
    if (form.profileImageUrl && !/^https?:\/\//.test(form.profileImageUrl)) next.profileImageUrl = 'Use a link starting with http:// or https://'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      setUser(await updateProfile({ fullName: form.fullName, phone: form.phone, profileImageUrl: form.profileImageUrl.trim() || null }))
      toast.show('Profile saved.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!pw.current) next.current = 'Enter your current password.'
    const problem = passwordProblem(pw.next)
    if (problem) next.next = problem
    if (pw.next !== pw.confirm) next.confirm = 'Passwords don’t match.'
    setPwErrors(next)
    if (Object.keys(next).length) return
    setPwSaving(true)
    try {
      await changePassword(pw.current, pw.next)
      setPw({ current: '', next: '', confirm: '' })
      toast.show('Password changed.')
    } catch (err) {
      if (err instanceof ApiError && err.details?.currentPassword) setPwErrors({ current: err.details.currentPassword })
      else toast.show(errorMessage(err), 'error')
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="My account" title="Profile" />

      <section className="panel">
        <div className="profile-head">
          <span className="avatar lg">{user.profileImageUrl ? <img src={user.profileImageUrl} alt="" /> : initials(user.fullName)}</span>
          <div className="stack" style={{ gap: 8 }}>
            <h2>{user.fullName}</h2>
            <div className="row">
              <StatusBadge status={user.accountStatus} />
              <StatusBadge status={user.isVerified ? 'Verified' : 'Not verified'} />
              <span className="muted">
                {user.customerType} customer · member since {formatDate(user.createdAt)}
              </span>
            </div>
          </div>
        </div>
        <form onSubmit={saveProfile} noValidate>
          <div className="form-grid">
            <Input label="Full name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} error={errors.fullName} />
            <Input label="Email" value={user.email} disabled hint="Contact support to change your email." />
            <Input label="Phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={errors.phone} />
            <Input
              label="Profile photo URL"
              value={form.profileImageUrl}
              onChange={(e) => setForm({ ...form, profileImageUrl: e.target.value })}
              error={errors.profileImageUrl}
              placeholder="https://…"
            />
          </div>
          <div className="form-actions">
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      </section>

      <section className="panel">
        <h2 className="panel-title">Change password</h2>
        <form onSubmit={savePassword} noValidate style={{ marginTop: 20 }}>
          <div className="form-grid">
            <Input
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={pw.current}
              onChange={(e) => setPw({ ...pw, current: e.target.value })}
              error={pwErrors.current}
            />
            <span />
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })}
              error={pwErrors.next}
              hint="8+ characters with letters and numbers"
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              error={pwErrors.confirm}
            />
          </div>
          <div className="form-actions">
            <Button type="submit" variant="secondary" loading={pwSaving}>
              Update password
            </Button>
          </div>
        </form>
      </section>
    </>
  )
}
