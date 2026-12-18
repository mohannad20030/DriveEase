import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listAllBookings } from '../../api/bookingApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import type { BookingStatus } from '../../types/booking'
import { BOOKING_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDate, formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

export default function AdminBookingsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<BookingStatus | ''>('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const bookings = useFetch(() => listAllBookings({ search: debounced, status, page, limit: TABLE_PAGE_SIZE }), [debounced, status, page])

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Bookings" lead="Approve or reject requests. Approval checks availability again so nothing is double-booked." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Booking #, customer or car…" />
        <Select aria-label="Status" placeholder="All statuses" value={status} options={BOOKING_STATUSES} onChange={(e) => { setStatus(e.target.value as BookingStatus | ''); setPage(1) }} />
      </div>
      {bookings.error ? (
        <ErrorMessage message={bookings.error} onRetry={bookings.reload} />
      ) : (
        <>
          <Table
            loading={bookings.loading}
            rows={bookings.data?.data ?? null}
            rowKey={(b) => b.id}
            emptyText="No bookings match."
            columns={[
              { key: 'id', header: '#', render: (b) => <span className="strong">#{b.id}</span> },
              { key: 'customer', header: 'Customer', render: (b) => <><span className="strong">{b.customerName}</span><span className="cell-sub">{b.companyName ?? 'Individual'}</span></> },
              { key: 'cars', header: 'Cars', render: (b) => <>{b.items.map((i) => i.carName).join(', ')}<span className="cell-sub">from {formatDateTime(b.items[0]?.startDate)}</span></> },
              { key: 'created', header: 'Requested', render: (b) => formatDate(b.createdAt) },
              { key: 'total', header: 'Total', render: (b) => <span className="strong">{formatPrice(b.totalAmount)}</span> },
              { key: 'status', header: 'Status', render: (b) => <div className="row" style={{ gap: 6 }}><StatusBadge status={b.bookingStatus} />{b.isPaid && <StatusBadge status="Paid" />}</div> },
              {
                key: 'open',
                header: '',
                render: (b) => (
                  <Link to={`/admin/bookings/${b.id}`} className="icon-btn">
                    {b.bookingStatus === 'Pending' ? 'Review' : 'Open'}
                  </Link>
                ),
              },
            ]}
          />
          {bookings.data && <Pagination page={bookings.data.page} totalPages={bookings.data.totalPages} total={bookings.data.total} onChange={setPage} />}
        </>
      )}
    </>
  )
}
