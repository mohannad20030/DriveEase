import type { CompanyDocument, UserDocument } from '../../types/document'
import { formatDate } from '../../utils/formatDate'
import StatusBadge from '../common/StatusBadge'
import PrivateFile from './PrivateFile'

type Doc = (UserDocument | CompanyDocument) & {
  companyId?: number
  documentSide?: string | null
  expiryDate?: string | null
}

export default function DocumentCard({ document }: { document: Doc }) {
  return (
    <article className="doc-card">
      <PrivateFile
        documentId={document.id}
        companyId={document.companyId}
        hasFile={document.hasFile}
        name={document.documentType}
      />
      <div className="row-between">
        <h4>
          {document.documentType}
          {document.documentSide ? ` · ${document.documentSide}` : ''}
        </h4>
        <StatusBadge status={document.verificationStatus} />
      </div>
      <span className="muted" style={{ fontSize: 13 }}>
        Uploaded {formatDate(document.uploadedAt)}
        {document.expiryDate ? ` · expires ${formatDate(document.expiryDate)}` : ''}
      </span>
      {document.reviewNotes && <p className="doc-note">{document.reviewNotes}</p>}
    </article>
  )
}