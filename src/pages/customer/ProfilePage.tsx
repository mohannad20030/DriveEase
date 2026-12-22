import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiError, errorMessage, fileUrl } from '../../api/client'
import { changePassword, updateProfile, uploadProfilePhoto } from '../../api/userApi'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import { initials } from '../../components/layout/Sidebar'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { formatDate } from '../../utils/formatDate'
import { PHONE_PATTERN, passwordProblem } from '../../utils/validation'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_SIZE_MB = 5

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: user?.fullName ?? '', phone: user?.phone ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({})
  const [pwSaving, setPwSaving] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)

  if (!user) return null

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.fullName.trim().length < 3) next.fullName = 'Enter your full name.'
    if (form.phone && !PHONE_PATTERN.test(form.phone)) next.phone = 'Enter a valid phone number.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      const updatedUser = await updateProfile({ fullName: form.fullName, phone: form.phone })
      setUser(updatedUser)
      toast.show('Profile saved.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const changePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const photo = event.target.files?.[0]
    event.target.value = ''
    if (!photo) return

    if (!PHOTO_TYPES.includes(photo.type)) {
      toast.show('Choose a JPG, PNG or WEBP photo.', 'error')
      return
    }
    if (photo.size > MAX_PHOTO_SIZE_MB * 1024 * 1024) {
      toast.show(`The photo can be at most ${MAX_PHOTO_SIZE_MB} MB.`, 'error')
      return
    }

    setPhotoUploading(true)
    try {
      const updatedUser = await uploadProfilePhoto(photo)
      setUser(updatedUser)
      toast.show('Profile photo updated.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setPhotoUploading(false)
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
      const details = err instanceof ApiError ? err.details : undefined
      if (details?.currentPassword || details?.newPassword) {
        setPwErrors({ current: details.currentPassword ?? '', next: details.newPassword ?? '' })
      } else {
        toast.show(errorMessage(err), 'error')
      }
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="My account" title="Profile" />

      <section className="panel">
        <div className="profile-head">
          <div className="profile-photo">
            <span className="avatar lg">
              {user.profileImageUrl ? <img src={fileUrl(user.profileImageUrl) ?? ''} alt="" /> : initials(user.fullName)}
            </span>
            <input
              ref={photoInput}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="sr-only"
              aria-label="Choose a profile photo"
              onChange={changePhoto}
            />
            <Button type="button" variant="secondary" size="sm" loading={photoUploading} onClick={() => photoInput.current?.click()}>
              Change photo
            </Button>
          </div>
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
