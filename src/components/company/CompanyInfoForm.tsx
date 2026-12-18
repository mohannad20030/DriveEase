import { useState, type FormEvent } from 'react'
import type { Company, CompanyInput } from '../../types/company'
import Button from '../common/Button'
import Input from '../common/Input'

interface CompanyInfoFormProps {
  company: Company
  saving: boolean
  serverErrors?: Record<string, string>
  onSave: (input: CompanyInput) => void
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function CompanyInfoForm({ company, saving, serverErrors = {}, onSave }: CompanyInfoFormProps) {
  const [form, setForm] = useState({
    companyName: company.companyName,
    registrationNumber: company.registrationNumber ?? '',
    address: company.address ?? '',
    contactEmail: company.contactEmail ?? '',
    contactPhone: company.contactPhone ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const all = { ...serverErrors, ...errors }

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: '' }))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.companyName.trim().length < 2) next.companyName = 'Enter the company name.'
    if (form.contactEmail && !EMAIL.test(form.contactEmail)) next.contactEmail = 'Enter a valid email.'
    setErrors(next)
    if (Object.keys(next).length) return
    onSave({
      companyName: form.companyName.trim(),
      registrationNumber: form.registrationNumber.trim() || null,
      address: form.address.trim() || null,
      contactEmail: form.contactEmail.trim() || null,
      contactPhone: form.contactPhone.trim() || null,
    })
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Input label="Company name" required value={form.companyName} onChange={set('companyName')} error={all.companyName} />
        <Input label="Registration number" value={form.registrationNumber} onChange={set('registrationNumber')} error={all.registrationNumber} />
        <Input label="Contact email" type="email" value={form.contactEmail} onChange={set('contactEmail')} error={all.contactEmail} />
        <Input label="Contact phone" value={form.contactPhone} onChange={set('contactPhone')} />
        <Input className="span-2" label="Address" value={form.address} onChange={set('address')} />
      </div>
      <div className="form-actions">
        <Button type="submit" loading={saving}>
          Save company
        </Button>
      </div>
    </form>
  )
}
