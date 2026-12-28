import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getBookingsToPay, getMyPayments } from '../../api/paymentApi'
import PayBookingModal from '../../components/bookings/PayBookingModal'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { BookingToPay } from '../../types/payment'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The page with the bookings to pay and the payment history.
export default function PaymentsPage() {
  const toast = useToast()
  const payments = useLiveFetch(getMyPayments)
  const bookingsToPay = useLiveFetch(getBookingsToPay)
  const [paying, setPaying] = useState<BookingToPay | null>(null)
  const toPay = bookingsToPay.data ?? []
  const paidTotal = payments.data?.filter((p) => p.paymentStatus === 'Paid').reduce((s, p) => s + p.amount, 0) ?? 0

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Payments" lead="Pay for approved bookings and see your payment history." />

      <div className="stats-grid">
        <div className="stat-card">
          <span>Waiting for payment</span>
          <strong>{toPay.length}</strong>
          <small>{formatPrice(toPay.reduce((s, b) => s + b.totalAmount, 0))}</small>
        </div>
        <div className="stat-card">
          <span>Total paid</span>
          <strong>{formatPrice(paidTotal)}</strong>
        </div>
      </div>

      <section className="panel">
        <h2 className="panel-title">To pay</h2>
        <div style={{ marginTop: 18 }}>
          {bookingsToPay.error ? (
            <ErrorMessage message={bookingsToPay.error} onRetry={bookingsToPay.reload} />
          ) : toPay.length === 0 ? (
            <EmptyState icon="✓" title="Nothing to pay" message="Approved bookings that need payment will appear here." />
          ) : (
            <div className="requirements">
              {toPay.map((b) => (
                <div key={b.bookingId} className="requirement">
                  <div>
                    <strong>
                      Booking #{b.bookingId} · {b.cars}
                    </strong>
                    <span className="cell-sub">Starts {formatDateTime(b.startDate)}</span>
                  </div>
                  <div className="row">
                    <strong className="car-price" style={{ margin: 0, fontSize: 24 }}>
                      {formatPrice(b.totalAmount)}
                    </strong>
                    <Button size="sm" onClick={() => setPaying(b)}>
                      Pay
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">History</h2>
        <div style={{ marginTop: 18 }}>
          {payments.error ? (
            <ErrorMessage message={payments.error} onRetry={payments.reload} />
          ) : (
            <Table
              loading={payments.loading}
              rows={payments.data}
              rowKey={(p) => p.id}
              emptyText="No payments yet."
              columns={[
                { key: 'date', header: 'Date', render: (p) => formatDateTime(p.createdAt) },
                { key: 'booking', header: 'Booking', render: (p) => <Link to={`/dashboard/bookings/${p.bookingId}`} className="text-red">#{p.bookingId}</Link> },
                { key: 'method', header: 'Method', render: (p) => p.paymentMethod ?? '—' },
                { key: 'ref', header: 'Reference', render: (p) => <code>{p.transactionReference ?? '—'}</code> },
                { key: 'amount', header: 'Amount', render: (p) => <span className="strong">{formatPrice(p.amount)}</span> },
                { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.paymentStatus} /> },
              ]}
            />
          )}
        </div>
      </section>

      <PayBookingModal
        booking={paying && { id: paying.bookingId, totalAmount: paying.totalAmount }}
        onClose={() => setPaying(null)}
        onPaid={() => {
          setPaying(null)
          toast.show('Payment recorded. Thank you!')
          payments.reload()
          bookingsToPay.reload()
        }}
      />
    </>
  )
}
