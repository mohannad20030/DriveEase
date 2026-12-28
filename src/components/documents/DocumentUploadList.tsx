import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { validateUpload } from '../../api/verificationApi'
import type { DocumentSide, UploadDocumentInput, VerificationStatus } from '../../types/document'
import Button from '../common/Button'
import DocumentSlot from './DocumentSlot'

export interface RequiredDocument {
  documentType: string
  documentSide: DocumentSide | null
}

interface UploadedDocument {
  documentType: string
  documentSide?: DocumentSide | null
  verificationStatus: VerificationStatus
  reviewNotes?: string | null
}

interface DocumentUploadListProps {
  requiredDocuments: RequiredDocument[]
  uploadedDocuments: UploadedDocument[]
  onUpload: (input: UploadDocumentInput) => Promise<unknown>
  onFinished: (sentCount: number) => void
}

// Makes the name of a document, for example "Driving License · Front".
function getLabel({ documentType, documentSide }: RequiredDocument): string {
  return documentSide ? `${documentType} · ${documentSide}` : documentType
}

// Finds the document that decides the status: the approved one, then the waiting one, then the newest one.
function findUploaded(uploadedDocuments: UploadedDocument[], required: RequiredDocument): UploadedDocument | undefined {
  const matches = uploadedDocuments.filter(
    (uploaded) =>
      uploaded.documentType === required.documentType && (uploaded.documentSide ?? null) === required.documentSide,
  )
  return (
    matches.find((uploaded) => uploaded.verificationStatus === 'Approved') ??
    matches.find((uploaded) => uploaded.verificationStatus === 'Pending') ??
    matches[0]
  )
}

// A list with one upload button for each document, and one button that sends all the chosen files.
export default function DocumentUploadList({ requiredDocuments, uploadedDocuments, onUpload, onFinished }: DocumentUploadListProps) {
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false)

  const chosenDocuments = requiredDocuments.filter((required) => files[getLabel(required)])

  // Checks the chosen file and keeps it until the customer confirms.
  const chooseFile = (label: string, file: File | null) => {
    const problem = file ? validateUpload(file) : null
    setErrors((oldErrors) => ({ ...oldErrors, [label]: problem ?? '' }))
    setFiles((oldFiles) => ({ ...oldFiles, [label]: problem ? null : file }))
  }

  // Sends the chosen files one after the other. A file that fails stays in the list with its error.
  const sendAll = async () => {
    setSending(true)
    let sentCount = 0

    for (const required of chosenDocuments) {
      const label = getLabel(required)
      try {
        await onUpload({ ...required, file: files[label]! })
        setFiles((oldFiles) => ({ ...oldFiles, [label]: null }))
        sentCount = sentCount + 1
      } catch (error) {
        setErrors((oldErrors) => ({ ...oldErrors, [label]: errorMessage(error) }))
      }
    }
    setSending(false)
    onFinished(sentCount)
  }

  return (
    <div className="stack">
      <div className="requirements">
        {requiredDocuments.map((required) => {
          const label = getLabel(required)
          const uploaded = findUploaded(uploadedDocuments, required)
          return (
            <DocumentSlot
              key={label}
              label={label}
              status={uploaded?.verificationStatus ?? null}
              reviewNotes={uploaded?.reviewNotes}
              file={files[label] ?? null}
              error={errors[label]}
              disabled={sending}
              onChange={(file) => chooseFile(label, file)}
            />
          )
        })}
      </div>
      <p className="muted">JPG, PNG, WEBP or PDF, up to 5 MB each. You can send a document again only if we ask for it.</p>
      <div>
        <Button onClick={sendAll} disabled={chosenDocuments.length === 0} loading={sending}>
          {chosenDocuments.length > 0 ? `Confirm upload (${chosenDocuments.length})` : 'Confirm upload'}
        </Button>
      </div>
    </div>
  )
}
