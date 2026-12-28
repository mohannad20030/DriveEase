import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { listAllInvoices, updateInvoiceStatus } from '../../api/invoiceApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { InvoiceStatus } from '../../types/invoice'
import { INVOICE_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDate } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The page with all the invoices.
export default function AdminInvoicesPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<InvoiceStatus | ''>('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const invoices = useLiveFetch(() => listAllInvoices({ search: debounced, status, page, limit: TABLE_PAGE_SIZE }), [debounced, status, page])
  const [busyId, setBusyId] = useState<number | null>(null)

  // Changes the status of an invoice.
  const change = async (id: number, next: InvoiceStatus) => {
    setBusyId(id)
    try {
      await updateInvoiceStatus(id, next)
      toast.show(`Invoice marked as ${next.toLowerCase()}.`)
      invoices.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const rows = invoices.data?.data ?? []
  const unpaidTotal = rows.filter((i) => i.invoiceStatus === 'Unpaid').reduce((s, i) => s + i.totalAmount, 0)

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Invoices" lead="One invoice is created for every approved booking." />
      <div className="stats-grid">
        <div className="stat-card">
          <span>Invoices</span>
          <strong>{invoices.data?.total ?? '—'}</strong>
        </div>
        <div className="stat-card">
          <span>Unpaid on this page</span>
          <strong>{formatPrice(unpaidTotal)}</strong>
        </div>
      </div>
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Invoice number, customer or booking…" />
        <Select aria-label="Status" placeholder="All statuses" value={status} options={INVOICE_STATUSES} onChange={(e) => { setStatus(e.target.value as InvoiceStatus | ''); setPage(1) }} />
      </div>
      {invoices.error ? (
        <ErrorMessage message={invoices.error} onRetry={invoices.reload} />
      ) : (
        <>
          <Table
            loading={invoices.loading}
            rows={invoices.data?.data ?? null}
            rowKey={(i) => i.id}
            emptyText="No invoices."
            columns={[
              { key: 'number', header: 'Invoice', render: (i) => <span className="strong">{i.invoiceNumber}</span> },
              { key: 'customer', header: 'Customer', render: (i) => i.customerName },
              { key: 'booking', header: 'Booking', render: (i) => <Link className="text-red" to={`/admin/bookings/${i.bookingId}`}>#{i.bookingId}</Link> },
              { key: 'issued', header: 'Issued', render: (i) => formatDate(i.issueDate) },
              { key: 'total', header: 'Total', render: (i) => <span className="strong">{formatPrice(i.totalAmount)}</span> },
              { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.invoiceStatus} /> },
              {
                key: 'change',
                header: 'Update',
                render: (i) => (
                  <Select
                    aria-label={`Change invoice ${i.invoiceNumber}`}
                    value={i.invoiceStatus}
                    disabled={busyId === i.id}
                    options={INVOICE_STATUSES}
                    onChange={(e) => change(i.id, e.target.value as InvoiceStatus)}
                    style={{ minWidth: 140, padding: '8px 40px 8px 12px' }}
                  />
                ),
              },
            ]}
          />
          {invoices.data && <Pagination page={invoices.data.page} totalPages={invoices.data.totalPages} total={invoices.data.total} onChange={setPage} />}
        </>
      )}
    </>
  )
}
