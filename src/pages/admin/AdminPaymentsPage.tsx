import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { listAllPayments, updatePaymentStatus } from '../../api/paymentApi'
import ConfirmDialog from '../../components/common/ConfirmDialog'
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
import type { Payment, PaymentStatus } from '../../types/payment'
import { PAYMENT_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The page with all the payments.
export default function AdminPaymentsPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<PaymentStatus | ''>('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const payments = useLiveFetch(() => listAllPayments({ search: debounced, status, page, limit: TABLE_PAGE_SIZE }), [debounced, status, page])
  const [change, setChange] = useState<{ payment: Payment; status: PaymentStatus } | null>(null)
  const [saving, setSaving] = useState(false)

  // Saves the new status of the payment.
  const apply = async () => {
    if (!change) return
    setSaving(true)
    try {
      await updatePaymentStatus(change.payment.id, change.status)
      toast.show(`Payment marked as ${change.status.toLowerCase()}.`)
      payments.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
      setChange(null)
    }
  }

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Payments" lead="Confirm cash and bank transfers, or record refunds." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Customer, booking or reference…" />
        <Select aria-label="Status" placeholder="All statuses" value={status} options={PAYMENT_STATUSES} onChange={(e) => { setStatus(e.target.value as PaymentStatus | ''); setPage(1) }} />
      </div>
      {payments.error ? (
        <ErrorMessage message={payments.error} onRetry={payments.reload} />
      ) : (
        <>
          <Table
            loading={payments.loading}
            rows={payments.data?.data ?? null}
            rowKey={(p) => p.id}
            emptyText="No payments yet."
            columns={[
              { key: 'date', header: 'Date', render: (p) => formatDateTime(p.createdAt) },
              { key: 'customer', header: 'Customer', render: (p) => <span className="strong">{p.customerName}</span> },
              { key: 'booking', header: 'Booking', render: (p) => <Link className="text-red" to={`/admin/bookings/${p.bookingId}`}>#{p.bookingId}</Link> },
              { key: 'method', header: 'Method', render: (p) => p.paymentMethod ?? '—' },
              { key: 'ref', header: 'Reference', render: (p) => <code>{p.transactionReference ?? '—'}</code> },
              { key: 'amount', header: 'Amount', render: (p) => <span className="strong">{formatPrice(p.amount)}</span> },
              { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.paymentStatus} /> },
              {
                key: 'change',
                header: 'Update',
                render: (p) => (
                  <Select
                    aria-label={`Change payment ${p.id}`}
                    value={p.paymentStatus}
                    options={PAYMENT_STATUSES}
                    onChange={(e) => setChange({ payment: p, status: e.target.value as PaymentStatus })}
                    style={{ minWidth: 140, padding: '8px 40px 8px 12px' }}
                  />
                ),
              },
            ]}
          />
          {payments.data && <Pagination page={payments.data.page} totalPages={payments.data.totalPages} total={payments.data.total} onChange={setPage} />}
        </>
      )}
      <ConfirmDialog
        open={Boolean(change)}
        title="Update payment?"
        message={`Payment of ${formatPrice(change?.payment.amount)} for booking #${change?.payment.bookingId ?? ''} will be marked as “${change?.status ?? ''}”.`}
        confirmText="Update"
        loading={saving}
        onConfirm={apply}
        onCancel={() => setChange(null)}
      />
    </>
  )
}
