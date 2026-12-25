import { Link } from 'react-router-dom'
import { getMyDocuments, uploadMyDocument } from '../../api/verificationApi'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import DocumentCard from '../../components/documents/DocumentCard'
import DocumentUploadForm from '../../components/documents/DocumentUploadForm'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { UserDocument, VerificationStatus } from '../../types/document'

function normalizeDocuments(data: unknown): UserDocument[] {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object' && 'documents' in data) {
    const nested = (data as { documents?: unknown }).documents
    if (Array.isArray(nested)) return nested
  }
  return []
}

function requirementStatus(docs: unknown, match: (d: UserDocument) => boolean): VerificationStatus | 'Missing' {
  const items = normalizeDocuments(docs)
  const found = items.filter(match)
  if (found.some((d) => d.verificationStatus === 'Approved')) return 'Approved'
  return found[0]?.verificationStatus ?? 'Missing'
}

export default function DocumentsPage() {
  const { user, isCompanyManager, refreshUser } = useAuth()
  const toast = useToast()
  const docs = useLiveFetch(getMyDocuments)
  const list = normalizeDocuments(docs.data)

  const requirements: [string, VerificationStatus | 'Missing'][] = [
    ['ID card or passport', requirementStatus(list, (d) => d.documentType === 'National ID' || d.documentType === 'Passport')],
    ['Driving license (front)', requirementStatus(list, (d) => d.documentType === 'Driving License' && d.documentSide === 'Front')],
    ['Driving license (back)', requirementStatus(list, (d) => d.documentType === 'Driving License' && d.documentSide === 'Back')],
  ]

  return (
    <>
      <PageTitle eyebrow="Verification" title="My documents" lead="We need these before you can book or be assigned as a driver." />

      {user?.isVerified ? (
        <div className="alert alert-success">
          <span>
            <strong>You’re verified.</strong> You can book cars and drive for your company.
          </span>
        </div>
      ) : (
        <div className="alert">
          <span>You are verified when all the documents below are approved. Our team usually reviews new documents within one business day. You’ll get a notification when it’s done.</span>
        </div>
      )}

      <div className="grid-2">
        <section className="panel">
          <h2 className="panel-title">What we need</h2>
          <div className="requirements" style={{ marginTop: 18 }}>
            {requirements.map(([label, status]) => (
              <div key={label} className="requirement">
                <strong>{label}</strong>
                {status === 'Missing' ? <span className="badge badge-red">Missing</span> : <StatusBadge status={status} />}
              </div>
            ))}
            {isCompanyManager && (
              <div className="requirement">
                <strong>Company registration documents</strong>
                <Link to="/dashboard/company" className="icon-btn">
                  Manage
                </Link>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Upload a document</h2>
          <p className="panel-subtitle" style={{ marginTop: 10 }}>
            Uploading the same document again replaces the old one.
          </p>
          <DocumentUploadForm
            documentTypes={['National ID', 'Passport', 'Driving License']}
            onUpload={async (input) => {
              await uploadMyDocument(input)
              toast.show('Document uploaded. We’ll review it soon.')
              docs.reload()
              refreshUser()
            }}
          />
        </section>
      </div>

      <section className="panel">
        <h2 className="panel-title">Uploaded</h2>
        <div style={{ marginTop: 20 }}>
          {docs.error ? (
            <ErrorMessage message={docs.error} onRetry={docs.reload} />
          ) : docs.loading && !docs.data ? (
            <Loader />
          ) : list.length === 0 ? (
            <EmptyState title="No documents yet" message="Upload your first document above." />
          ) : (
            <div className="doc-grid">
              {list.map((d) => (
                <DocumentCard key={d.id} document={d} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}