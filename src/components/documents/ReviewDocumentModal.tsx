import { useState } from 'react'
import { errorMessage } from '../../api/client'
import type { PendingDocument, ReviewDecision } from '../../types/document'
import { formatDate } from '../../utils/formatDate'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'
import StatusBadge from '../common/StatusBadge'
import { isImage } from './DocumentCard'

interface ReviewDocumentModalProps {
  document: PendingDocument | null
  onClose: () => void
  onReview: (decision: ReviewDecision, notes: string) => Promise<void>
}

export default function ReviewDocumentModal({ document, onClose, onReview }: ReviewDocumentModalProps) {
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<ReviewDecision | null>(null)

  const decide = async (decision: ReviewDecision) => {
    if (decision !== 'Approved' && !notes.trim()) {
      setError('Add a note so the customer knows what to fix.')
      return
    }
    setBusy(decision)
    setError('')
    try {
      await onReview(decision, notes.trim())
      setNotes('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={Boolean(document)} title="Review document" onClose={onClose} wide>
      {document && (
        <div className="stack">
          <div className="row-between">
            <div>
              <strong style={{ color: '#fff', fontSize: 18 }}>{document.ownerName}</strong>
              <span className="cell-sub">{document.ownerEmail}</span>
            </div>
            <StatusBadge status={document.verificationStatus} />
          </div>
          <p className="muted">
            {document.kind === 'company' ? 'Company document' : 'Personal document'} · {document.documentType}
            {document.documentSide ? ` (${document.documentSide})` : ''} · uploaded {formatDate(document.uploadedAt)}
            {document.expiryDate ? ` · expires ${formatDate(document.expiryDate)}` : ''}
          </p>
          {isImage(document.fileUrl) ? (
            <img className="review-image" src={document.fileUrl} alt={document.documentType} />
          ) : (
            <a className="btn btn-secondary btn-sm" href={document.fileUrl} target="_blank" rel="noreferrer">
              Open file
            </a>
          )}
          <Input
            label="Notes for the customer"
            multiline
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value)
              setError('')
            }}
            placeholder="Required when rejecting or asking for a new upload"
            error={error}
          />
          <div className="form-actions" style={{ marginTop: 0 }}>
            <Button variant="success" onClick={() => decide('Approved')} loading={busy === 'Approved'} disabled={Boolean(busy)}>
              Approve
            </Button>
            <Button variant="secondary" onClick={() => decide('Resubmission Required')} loading={busy === 'Resubmission Required'} disabled={Boolean(busy)}>
              Ask to resubmit
            </Button>
            <Button variant="danger" onClick={() => decide('Rejected')} loading={busy === 'Rejected'} disabled={Boolean(busy)}>
              Reject
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
