import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiError, errorMessage, fileUrl } from '../../api/client'
import { changeEmail, changePassword, updateProfile, uploadProfilePhoto } from '../../api/userApi'
import DeleteAccount from '../../components/account/DeleteAccount'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import PhoneInput from '../../components/common/PhoneInput'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import { initials } from '../../components/layout/Sidebar'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { formatDate } from '../../utils/formatDate'
import { shrinkPhoto } from '../../utils/shrinkPhoto'
import { isPhoneCorrect } from '../../utils/phone'
import { EMAIL_PATTERN, fullNameProblem, passwordProblem } from '../../utils/validation'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_SIZE_MB = 10

// The page where the user changes their details, photo, email and password.
export default function ProfilePage() {
  const { user, setUser, logout } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ fullName: user?.fullName ?? '', phone: user?.phone ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({})
  const [pwSaving, setPwSaving] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [emailPassword, setEmailPassword] = useState('')
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({})
  const [emailSaving, setEmailSaving] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)

  if (!user) return null

  // Checks and saves the name and the phone.
  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    const nameProblem = fullNameProblem(form.fullName)
    if (nameProblem) next.fullName = nameProblem
    if (form.phone && !isPhoneCorrect(form.phone)) next.phone = 'Enter a valid phone number.'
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

  // Checks the photo, makes it smaller, then uploads it.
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
      const smallPhoto = await shrinkPhoto(photo)
      const updatedUser = await uploadProfilePhoto(smallPhoto)
      setUser(updatedUser)
      toast.show('Profile photo updated.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setPhotoUploading(false)
    }
  }

  // Checks and saves the new password, then logs the user out.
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
      toast.show('Password changed. Please log in with your new password.')
      await logout()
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

  // Checks and saves the new email, then logs the user out.
  const saveEmail = async (event: FormEvent) => {
    event.preventDefault()
    const problems: Record<string, string> = {}
    if (!EMAIL_PATTERN.test(newEmail.trim())) problems.newEmail = 'Enter a valid email.'
    if (!emailPassword) problems.currentPassword = 'Enter your current password.'
    setEmailErrors(problems)
    if (Object.keys(problems).length > 0) return

    setEmailSaving(true)
    try {
      await changeEmail(newEmail.trim(), emailPassword)
      toast.show('Email changed. Please log in with your new email.')
      await logout()
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setEmailErrors(err.details)
      } else {
        toast.show(errorMessage(err), 'error')
      }
    } finally {
      setEmailSaving(false)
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
            <Button type="button" size="sm" loading={photoUploading} onClick={() => photoInput.current?.click()}>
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
            <Input label="Email" value={user.email} disabled hint="You can change it below." />
            <PhoneInput label="Phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} error={errors.phone} />
          </div>
          <div className="form-actions">
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      </section>

      <section className="panel">
        <h2 className="panel-title">Change email</h2>
        <p className="muted">You will be logged out and can log in again with your new email.</p>
        <form onSubmit={saveEmail} noValidate style={{ marginTop: 20 }}>
          <div className="form-grid">
            <Input
              label="New email"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              error={emailErrors.newEmail}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              value={emailPassword}
              onChange={(event) => setEmailPassword(event.target.value)}
              error={emailErrors.currentPassword}
              hint="Your current password, to confirm it's you"
            />
          </div>
          <div className="form-actions">
            <Button type="submit" loading={emailSaving}>
              Update email
            </Button>
          </div>
        </form>
      </section>

      <section className="panel">
        <h2 className="panel-title">Change password</h2>
        <p className="muted">You will be logged out and can log in again with your new password.</p>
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
            <Button type="submit" loading={pwSaving}>
              Update password
            </Button>
          </div>
        </form>
      </section>

      <DeleteAccount />
    </>
  )
}
