import { useState } from 'react'
import { getBooking } from '../../api/bookingApi'
import { getMyInvoices } from '../../api/invoiceApi'
import Button from '../../components/common/Button'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import Modal from '../../components/common/Modal'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useFetch } from '../../hooks/useFetch'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import type { Invoice } from '../../types/invoice'
import { calculateRentalPrice } from '../../utils/calculateRentalPrice'
import { formatDate, formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// Shows one invoice with the cars of its booking.
function InvoiceView({ invoice }: { invoice: Invoice }) {
  const booking = useFetch(() => getBooking(invoice.bookingId), [invoice.bookingId])
  if (booking.loading) return <Loader />
  if (booking.error || !booking.data) return <ErrorMessage message={booking.error ?? ''} />
  const b = booking.data

  return (
    <div className="stack" id="invoice-print">
      <div className="row-between">
        <div>
          <strong style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 26 }}>DriveEase</strong>
          <span className="cell-sub">Beirut, Lebanon · billing@driveease.com</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <strong style={{ color: '#fff' }}>{invoice.invoiceNumber}</strong>
          <span className="cell-sub">Issued {formatDate(invoice.issueDate)}</span>
          <StatusBadge status={invoice.invoiceStatus} />
        </div>
      </div>
      <p className="muted">
        Billed to <strong style={{ color: '#fff' }}>{b.companyName ?? b.customerName}</strong> · booking #{b.id}
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Car</th>
              <th>Period</th>
              <th>Days</th>
              <th>Delivery</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {b.items.map((i) => (
              <tr key={i.id}>
                <td className="strong">{i.carName}</td>
                <td>
                  {formatDateTime(i.startDate)}
                  <span className="cell-sub">{formatDateTime(i.endDate)}</span>
                </td>
                <td>{calculateRentalPrice({ dailyPrice: i.dailyPriceSnapshot, weeklyPrice: null, monthlyPrice: null }, i.startDate, i.endDate).days}</td>
                <td>{formatPrice(i.location?.deliveryFee ?? 0)}</td>
                <td className="strong">{formatPrice(i.itemTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="summary-row summary-total">
        <span>Total</span>
        <strong>{formatPrice(invoice.totalAmount)}</strong>
      </div>
    </div>
  )
}

// The page with the invoices of the customer.
export default function InvoicesPage() {
  const invoices = useLiveFetch(getMyInvoices)
  const [open, setOpen] = useState<Invoice | null>(null)

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Invoices" lead="An invoice is created as soon as a booking is approved." />
      <section className="panel">
        {invoices.error ? (
          <ErrorMessage message={invoices.error} onRetry={invoices.reload} />
        ) : (
          <Table
            loading={invoices.loading}
            rows={invoices.data}
            rowKey={(i) => i.id}
            emptyText="No invoices yet."
            columns={[
              { key: 'number', header: 'Invoice', render: (i) => <span className="strong">{i.invoiceNumber}</span> },
              { key: 'date', header: 'Issued', render: (i) => formatDate(i.issueDate) },
              { key: 'booking', header: 'Booking', render: (i) => `#${i.bookingId}` },
              { key: 'total', header: 'Total', render: (i) => <span className="strong">{formatPrice(i.totalAmount)}</span> },
              { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.invoiceStatus} /> },
              {
                key: 'view',
                header: '',
                render: (i) => (
                  <button type="button" className="icon-btn" onClick={() => setOpen(i)}>
                    View
                  </button>
                ),
              },
            ]}
          />
        )}
      </section>
      <Modal open={Boolean(open)} title="Invoice" onClose={() => setOpen(null)} wide>
        {open && (
          <>
            <InvoiceView invoice={open} />
            <div className="form-actions">
              <Button variant="secondary" onClick={() => window.print()}>
                Print / save as PDF
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  )
}
