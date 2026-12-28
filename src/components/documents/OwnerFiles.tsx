import type { PendingDocument } from '../../types/document'
import StatusBadge from '../common/StatusBadge'

interface OwnerFilesProps {
  documents: PendingDocument[]
  onOpen: (document: PendingDocument) => void
}

// Shows all the files of one person or company. A click opens the file to review it.
export default function OwnerFiles({ documents, onOpen }: OwnerFilesProps) {
  return (
    <div className="document-files">
      {documents.map((document) => (
        <button key={document.id} type="button" className="document-file" onClick={() => onOpen(document)}>
          {document.documentType}
          {document.documentSide ? ` · ${document.documentSide}` : ''}
          <StatusBadge status={document.verificationStatus} />
        </button>
      ))}
    </div>
  )
}
