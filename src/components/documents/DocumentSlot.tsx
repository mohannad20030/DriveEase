import { useRef, type ChangeEvent } from 'react'
import type { VerificationStatus } from '../../types/document'
import Button from '../common/Button'
import StatusBadge from '../common/StatusBadge'

const ACCEPTED_FILES = 'image/jpeg,image/png,image/webp,application/pdf'

interface DocumentSlotProps {
  label: string
  status: VerificationStatus | null
  reviewNotes?: string | null
  file: File | null
  error?: string
  disabled: boolean
  onChange: (file: File | null) => void
}

// One document with its own upload button. It is locked while we review it and after we approve it.
export default function DocumentSlot({ label, status, reviewNotes, file, error, disabled, onChange }: DocumentSlotProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const isLocked = status === 'Pending' || status === 'Approved'

  // Remembers the chosen file. It is not sent yet.
  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const chosenFile = event.target.files?.[0]
    event.target.value = ''
    if (chosenFile) onChange(chosenFile)
  }

  return (
    <div className="requirement document-slot">
      <div>
        <strong>{label}</strong>
        {file && <span className="cell-sub">{file.name}</span>}
        {status === 'Pending' && <span className="cell-sub">Waiting for our review</span>}
        {!isLocked && !file && reviewNotes && <span className="cell-sub">{reviewNotes}</span>}
        {error && <span className="field-error">{error}</span>}
      </div>
      <div className="table-actions">
        {file ? <span className="badge badge-blue">Ready to send</span> : status ? <StatusBadge status={status} /> : <span className="badge badge-gray">Not uploaded</span>}
        {!isLocked && (
          <>
            <input ref={fileInput} type="file" accept={ACCEPTED_FILES} className="sr-only" aria-label={label} tabIndex={-1} onChange={chooseFile} />
            <Button size="sm" variant={file ? 'secondary' : 'primary'} disabled={disabled} aria-label={`${file ? 'Change' : 'Upload'} ${label}`} onClick={() => fileInput.current?.click()}>
              {file ? 'Change' : 'Upload'}
            </Button>
            {file && (
              <button type="button" className="icon-btn danger" disabled={disabled} aria-label={`Remove ${label}`} onClick={() => onChange(null)}>
                ×
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
