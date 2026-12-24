import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../api/client'
import { validateUpload } from '../../api/verificationApi'
import type { DocumentSide, UploadDocumentInput } from '../../types/document'
import Button from '../common/Button'
import FileUpload from '../common/FileUpload'
import Input from '../common/Input'
import Select from '../common/Select'

interface DocumentUploadFormProps {
  documentTypes: string[]
  withSide?: boolean
  withExpiry?: boolean
  onUpload: (input: UploadDocumentInput) => Promise<void>
}

/** Driving licenses need a side (front and back are uploaded separately). */
export default function DocumentUploadForm({ documentTypes, withSide = true, withExpiry = true, onUpload }: DocumentUploadFormProps) {
  const [documentType, setDocumentType] = useState(documentTypes[0])
  const [side, setSide] = useState<DocumentSide>('Front')
  const [expiryDate, setExpiryDate] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const needsSide = withSide && (documentType === 'Driving License' || documentType === 'National ID')
  const needsExpiryDate = withExpiry && documentType === 'Driving License'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) return setError('Choose a file to upload.')
    const problem = validateUpload(file)
    if (problem) return setError(problem)
    if (needsExpiryDate && !expiryDate) return setError('Enter the expiry date of your driving license.')
    if (withExpiry && expiryDate && new Date(expiryDate) < new Date()) return setError('This document has already expired.')
    setSaving(true)
    setError('')
    try {
      await onUpload({ documentType, documentSide: needsSide ? side : null, expiryDate: expiryDate || null, file })
      setFile(null)
      setExpiryDate('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <div className="form-grid">
        <Select label="Document" value={documentType} onChange={(e) => setDocumentType(e.target.value)} options={documentTypes} />
        {needsSide ? (
          <Select label="Side" value={side} onChange={(e) => setSide(e.target.value as DocumentSide)} options={['Front', 'Back']} />
        ) : (
          <span />
        )}
        {withExpiry && (
          <Input label="Expiry date" type="date" required={needsExpiryDate} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} hint="As printed on the document" />
        )}
      </div>
      <FileUpload
        label="File"
        file={file}
        onChange={(f) => {
          setFile(f)
          setError('')
        }}
        error={error}
      />
      <div>
        <Button type="submit" loading={saving}>
          Upload
        </Button>
      </div>
    </form>
  )
}
