import { getMyDocuments, uploadMyDocument } from '../../api/verificationApi'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import DocumentCard from '../../components/documents/DocumentCard'
import DocumentUploadList, { type RequiredDocument } from '../../components/documents/DocumentUploadList'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { UserDocument } from '../../types/document'

// Makes sure that we always work with a list of documents.
function normalizeDocuments(data: unknown): UserDocument[] {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object' && 'documents' in data) {
    const nested = (data as { documents?: unknown }).documents
    if (Array.isArray(nested)) return nested
  }
  return []
}

// Checks if this document, and this side if it has one, is approved.
function hasApproved(documents: UserDocument[], documentType: string, documentSide?: string): boolean {
  return documents.some(
    (document) =>
      document.documentType === documentType &&
      document.verificationStatus === 'Approved' &&
      (!documentSide || document.documentSide === documentSide),
  )
}

// Checks if this person can drive: an approved ID or passport, and both sides of the driving license.
function canDrive(documents: UserDocument[]): boolean {
  const hasId = hasApproved(documents, 'National ID') || hasApproved(documents, 'Passport')
  return hasId && hasApproved(documents, 'Driving License', 'Front') && hasApproved(documents, 'Driving License', 'Back')
}

const REQUIRED_DOCUMENTS: RequiredDocument[] = [
  { documentType: 'National ID', documentSide: 'Front' },
  { documentType: 'National ID', documentSide: 'Back' },
  { documentType: 'Passport', documentSide: null },
  { documentType: 'Driving License', documentSide: 'Front' },
  { documentType: 'Driving License', documentSide: 'Back' },
]

// The page where the customer uploads their documents. A company owner only needs it to drive.
export default function DocumentsPage() {
  const { isCompanyManager, refreshUser } = useAuth()
  const toast = useToast()
  const docs = useLiveFetch(getMyDocuments)
  const list = normalizeDocuments(docs.data)

  return (
    <>
      <PageTitle
        eyebrow="Verification"
        title={isCompanyManager ? 'Driver documents' : 'My documents'}
        lead={
          isCompanyManager
            ? 'You only need these if you want to drive the cars yourself. The documents of your company are in Company info.'
            : 'We need these before you can book or be assigned as a driver.'
        }
      />

      {canDrive(list) ? (
        <div className="alert alert-success">
          <span>
            <strong>You’re verified.</strong> {isCompanyManager ? 'You can choose yourself as the driver when you book.' : 'You can book cars and drive for your company.'}
          </span>
        </div>
      ) : (
        <div className="alert">
          <span>You are verified when all the documents below are approved. Our team usually reviews new documents within one business day. You’ll get a notification when it’s done.</span>
        </div>
      )}

      <section className="panel">
        <h2 className="panel-title">Your documents</h2>
        <p className="panel-subtitle" style={{ margin: '10px 0 18px' }}>
          We need your ID card or your passport (one is enough), and both sides of your driving license. Choose your files, then confirm the upload once.
        </p>
        <DocumentUploadList
          requiredDocuments={REQUIRED_DOCUMENTS}
          uploadedDocuments={list}
          onUpload={uploadMyDocument}
          onFinished={(sentCount) => {
            if (sentCount > 0) toast.show(`${sentCount} document${sentCount === 1 ? '' : 's'} sent. We’ll review them soon.`)
            docs.reload()
            refreshUser()
          }}
        />
      </section>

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