import type { CompanyDocument, UserDocument } from '../../types/document'
import { formatDate } from '../../utils/formatDate'
import StatusBadge from '../common/StatusBadge'

type Doc = (UserDocument | CompanyDocument) & {
  documentSide?: string | null
  expiryDate?: string | null
  fileUrl?: string | null
}

export function isImage(url?: string | null): boolean {
  if (!url) return false
  return (
    url.startsWith('data:image') ||
    url.startsWith('blob:') ||
    /\.(png|jpe?g|webp|avif|gif)(\?|$)/i.test(url) ||
    url.includes('images.unsplash.com')
  )
}

export default function DocumentCard({ document }: { document: Doc }) {
  const hasFileUrl = Boolean(document.fileUrl)
  const showImage = isImage(document.fileUrl)

  return (
    <article className="doc-card">
      {hasFileUrl ? (
        <a className="doc-preview" href={document.fileUrl!} target="_blank" rel="noreferrer">
          {showImage ? <img src={document.fileUrl!} alt={document.documentType} /> : 'Open file'}
        </a>
      ) : (
        <div className="doc-preview doc-preview--private">Private file</div>
      )}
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