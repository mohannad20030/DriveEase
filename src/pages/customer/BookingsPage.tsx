import { fileUrl } from '../../api/client'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getMyBookings } from '../../api/bookingApi'
import BookingStatusTimeline from '../../components/bookings/BookingStatusTimeline'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import type { BookingStatus } from '../../types/booking'
import { BOOKING_STATUSES, FALLBACK_CAR_IMAGE } from '../../utils/constants'
import { formatDate, formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The page with the bookings of the customer.
export default function BookingsPage() {
  const [status, setStatus] = useState<BookingStatus | ''>('')
  const [page, setPage] = useState(1)
  const bookings = useLiveFetch(() => getMyBookings({ status, page, limit: 5 }), [status, page])

  return (
    <>
      <PageTitle
        eyebrow="Rentals"
        title="My bookings"
        actions={
          <Select
            aria-label="Filter by status"
            placeholder="All statuses"
            value={status}
            options={BOOKING_STATUSES}
            onChange={(e) => {
              setStatus(e.target.value as BookingStatus | '')
              setPage(1)
            }}
          />
        }
      />

      {bookings.error ? (
        <ErrorMessage message={bookings.error} onRetry={bookings.reload} />
      ) : bookings.loading && !bookings.data ? (
        <Loader />
      ) : !bookings.data?.data.length ? (
        <section className="panel">
          <EmptyState
            title={status ? `No ${status.toLowerCase()} bookings` : 'No bookings yet'}
            message="When you send a booking request, it shows up here."
            action={
              <Link to="/cars" className="btn btn-primary btn-sm">
                Browse cars
              </Link>
            }
          />
        </section>
      ) : (
        <div style={{ opacity: bookings.loading ? 0.5 : 1 }}>
          {bookings.data.data.map((b) => (
            <article key={b.id} className="booking-card">
              <div className="booking-card-head">
                <div>
                  <h3>Booking #{b.id}</h3>
                  <span className="muted">
                    Requested {formatDate(b.createdAt)}
                    {b.companyName ? ` · ${b.companyName}` : ''}
                  </span>
                </div>
                <div className="row">
                  {b.isPaid && <StatusBadge status="Paid" />}
                  <StatusBadge status={b.bookingStatus} />
                </div>
              </div>
              <div className="booking-cars">
                {b.items.map((i) => (
                  <div key={i.id} className="booking-car">
                    <img src={fileUrl(i.carImage) ?? FALLBACK_CAR_IMAGE} alt="" />
                    <div>
                      <strong>{i.carName}</strong>
                      <span>
                        {formatDateTime(i.startDate)} → {formatDateTime(i.endDate)} · {i.location?.pickupType ?? 'Office'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ margin: '18px 0 8px' }}>
                <BookingStatusTimeline booking={b} />
              </div>
              <div className="row-between">
                <strong className="car-price" style={{ margin: 0, fontSize: 28 }}>
                  {formatPrice(b.totalAmount)}
                </strong>
                <Link to={`/dashboard/bookings/${b.id}`} className="btn btn-secondary btn-sm">
                  View details
                </Link>
              </div>
            </article>
          ))}
          <Pagination page={bookings.data.page} totalPages={bookings.data.totalPages} total={bookings.data.total} onChange={setPage} />
        </div>
      )}
    </>
  )
}
