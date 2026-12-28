import { useState } from 'react'
import { listDocumentOwners, reviewDocument, type DocumentQuery } from '../../api/verificationApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import Table from '../../components/common/Table'
import OwnerFiles from '../../components/documents/OwnerFiles'
import ReviewDocumentModal from '../../components/documents/ReviewDocumentModal'
import { useDebounce } from '../../hooks/useDebounce'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { PendingDocument } from '../../types/document'
import { TABLE_PAGE_SIZE, VERIFICATION_STATUSES } from '../../utils/constants'
import { formatDateTime } from '../../utils/formatDate'

// The page where the admin reviews the documents, with one row for each person or company.
export default function AdminVerificationsPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<DocumentQuery['status']>('Pending')
  const [kind, setKind] = useState<DocumentQuery['kind']>('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const docs = useLiveFetch(() => listDocumentOwners({ search: debounced, status, kind, page, limit: TABLE_PAGE_SIZE }), [debounced, status, kind, page])
  const [reviewing, setReviewing] = useState<PendingDocument | null>(null)

  return (
    <>
      <PageTitle eyebrow="Customers" title="Verifications" lead="Check IDs, passports, driving licenses and company documents." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Customer, company or document…" />
        <Select
          aria-label="Status"
          placeholder="All statuses"
          value={status}
          options={VERIFICATION_STATUSES}
          onChange={(e) => { setStatus(e.target.value as DocumentQuery['status']); setPage(1) }}
        />
        <Select
          aria-label="Owner"
          placeholder="People & companies"
          value={kind}
          options={[{ value: 'user', label: 'People' }, { value: 'company', label: 'Companies' }]}
          onChange={(e) => { setKind(e.target.value as DocumentQuery['kind']); setPage(1) }}
        />
      </div>
      {docs.error ? (
        <ErrorMessage message={docs.error} onRetry={docs.reload} />
      ) : (
        <>
          <Table
            loading={docs.loading}
            rows={docs.data?.data ?? null}
            rowKey={(owner) => owner.key}
            emptyText={status === 'Pending' ? 'No documents waiting. You’re all caught up.' : 'No documents match.'}
            columns={[
              { key: 'owner', header: 'Owner', render: (owner) => <><span className="strong">{owner.name}</span><span className="cell-sub">{owner.email}</span></> },
              { key: 'kind', header: 'For', render: (owner) => (owner.kind === 'company' ? 'Company' : 'Person') },
              { key: 'files', header: 'Files (click one to review it)', render: (owner) => <OwnerFiles documents={owner.documents} onOpen={setReviewing} /> },
              { key: 'uploaded', header: 'Last upload', render: (owner) => formatDateTime(owner.documents[0].uploadedAt) },
            ]}
          />
          {docs.data && <Pagination page={docs.data.page} totalPages={docs.data.totalPages} total={docs.data.total} onChange={setPage} />}
        </>
      )}
      <ReviewDocumentModal
        key={reviewing ? `${reviewing.kind}-${reviewing.id}` : 'closed'}
        document={reviewing}
        onClose={() => setReviewing(null)}
        onReview={async (decision, notes) => {
          if (!reviewing) return
          await reviewDocument({ kind: reviewing.kind, id: reviewing.id, decision, notes })
          toast.show(`Document ${decision === 'Approved' ? 'approved' : decision === 'Rejected' ? 'rejected' : 'returned for resubmission'}.`)
          setReviewing(null)
          docs.reload()
        }}
      />
    </>
  )
}
