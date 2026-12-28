import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listAllBookings } from '../../api/bookingApi'
import { getReportSummary } from '../../api/reportApi'
import CancelBookingDialog from '../../components/bookings/CancelBookingDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import type { Booking, BookingStep } from '../../types/booking'
import { getNextStep } from '../../utils/bookingSteps'
import { TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The page with all the bookings, in one tab for each step.
export default function AdminBookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const step = (searchParams.get('step') ?? '') as BookingStep | ''
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [bookingToCancel, setBookingToCancel] = useState<Booking | null>(null)
  const debounced = useDebounce(search)
  const summary = useLiveFetch(getReportSummary)
  const bookings = useLiveFetch(
    () => listAllBookings({ search: debounced, step, page, limit: TABLE_PAGE_SIZE }),
    [debounced, step, page],
  )

  const tabs: { step: BookingStep | ''; label: string; count?: number }[] = [
    { step: '', label: 'All' },
    { step: 'approval', label: 'To approve', count: summary.data?.pendingBookings },
    { step: 'payment', label: 'Waiting for payment', count: summary.data?.unpaidBookings },
    { step: 'handover', label: 'Ready to hand over', count: summary.data?.bookingsToHandOver },
    { step: 'return', label: 'With customers', count: summary.data?.bookingsToReturn },
  ]

  // Opens another tab and goes back to page 1.
  const openTab = (newStep: BookingStep | '') => {
    setSearchParams(newStep ? { step: newStep } : {})
    setPage(1)
  }

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Bookings" lead="Each booking goes through four steps: approve, payment, hand over, return." />
      <div className="tabs">
        {tabs.map((tab) => (
          <button key={tab.label} type="button" className={tab.step === step ? 'active' : ''} onClick={() => openTab(tab.step)}>
            {tab.label}
            {Boolean(tab.count) && <span className="nav-count">{tab.count}</span>}
          </button>
        ))}
      </div>
      <div className="toolbar">
        <SearchBar
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          placeholder="Booking #, customer or car…"
        />
      </div>
      {bookings.error ? (
        <ErrorMessage message={bookings.error} onRetry={bookings.reload} />
      ) : (
        <>
          <Table
            loading={bookings.loading}
            rows={bookings.data?.data ?? null}
            rowKey={(b) => b.id}
            emptyText={step ? 'Nothing to do here.' : 'No bookings match.'}
            columns={[
              {
                key: 'booking',
                header: 'Booking',
                render: (b) => (
                  <>
                    <span className="strong">#{b.id} · {b.companyName ?? b.customerName}</span>
                    <span className="cell-sub">{formatPrice(b.totalAmount)}</span>
                  </>
                ),
              },
              {
                key: 'cars',
                header: 'Cars',
                render: (b) => (
                  <>
                    {b.items.map((item) => item.carName).join(', ')}
                    <span className="cell-sub">from {formatDateTime(b.items[0]?.startDate)}</span>
                  </>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (b) => (
                  <div className="row" style={{ gap: 6 }}>
                    <StatusBadge status={b.bookingStatus} />
                    {b.isPaid && <StatusBadge status="Paid" />}
                  </div>
                ),
              },
              { key: 'next', header: 'Next step', render: (b) => getNextStep(b) },
              {
                key: 'open',
                header: '',
                render: (b) => (
                  <div className="row" style={{ gap: 6 }}>
                    <Link to={`/admin/bookings/${b.id}`} className="icon-btn">
                      Open
                    </Link>
                    {b.bookingStatus === 'Approved' && !b.isPaid && (
                      <button type="button" className="icon-btn danger" onClick={() => setBookingToCancel(b)}>
                        Cancel booking
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          {bookings.data && (
            <Pagination page={bookings.data.page} totalPages={bookings.data.totalPages} total={bookings.data.total} onChange={setPage} />
          )}
        </>
      )}
      {bookingToCancel && (
        <CancelBookingDialog
          booking={bookingToCancel}
          onCancelled={() => {
            bookings.reload()
            summary.reload()
          }}
          onClose={() => setBookingToCancel(null)}
        />
      )}
    </>
  )
}
