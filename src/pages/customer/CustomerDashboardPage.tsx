import { fileUrl } from '../../api/client'
import { Link } from 'react-router-dom'
import { getMyBookings } from '../../api/bookingApi'
import { getMyInvoices } from '../../api/invoiceApi'
import { getNotifications } from '../../api/notificationApi'
import BookingStatusTimeline from '../../components/bookings/BookingStatusTimeline'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { FALLBACK_CAR_IMAGE } from '../../utils/constants'
import { formatDateTime, timeAgo } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// The first page of the customer, with the next bookings, unpaid invoices and notifications.
export default function CustomerDashboardPage() {
  const { user, isCompanyManager } = useAuth()
  const bookings = useLiveFetch(() => getMyBookings({ limit: 50 }))
  const invoices = useLiveFetch(getMyInvoices)
  const notifications = useLiveFetch(getNotifications)

  if (!user) return null
  const all = bookings.data?.data ?? []
  const upcoming = all.filter((b) => b.bookingStatus === 'Pending' || b.bookingStatus === 'Approved').slice(0, 3)
  const unreadCount = notifications.data?.filter((notification) => !notification.isRead).length ?? 0
  const unpaid = invoices.data?.filter((i) => i.invoiceStatus === 'Unpaid') ?? []

  return (
    <>
      <PageTitle eyebrow="Customer dashboard" title={`Hi, ${user.fullName.split(' ')[0]}`} lead="Here’s what’s happening with your rentals." />

      {!user.isVerified && (
        <div className="alert alert-warning">
          <span>
            <strong>Your account isn’t verified yet.</strong>{' '}
            {isCompanyManager
              ? 'Upload a registration document of your company to start booking.'
              : 'Upload your ID or passport and both sides of your driving license to start booking.'}
          </span>
          <Link to={isCompanyManager ? '/dashboard/company' : '/dashboard/documents'} className="btn btn-primary btn-sm">
            Upload documents
          </Link>
        </div>
      )}

      <div className="stats-grid">
        <Link to="/dashboard/bookings" className="stat-card">
          <span>Active bookings</span>
          <strong>{all.filter((b) => b.bookingStatus === 'Approved').length}</strong>
        </Link>
        <Link to="/dashboard/bookings" className="stat-card">
          <span>Waiting approval</span>
          <strong>{all.filter((b) => b.bookingStatus === 'Pending').length}</strong>
        </Link>
        <Link to="/dashboard/invoices" className="stat-card">
          <span>Unpaid invoices</span>
          <strong>{unpaid.length}</strong>
          <small>{formatPrice(unpaid.reduce((s, i) => s + i.totalAmount, 0))} due</small>
        </Link>
        <Link to="/dashboard/bookings" className="stat-card">
          <span>Completed rentals</span>
          <strong>{all.filter((b) => b.bookingStatus === 'Completed').length}</strong>
        </Link>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Upcoming</h2>
            <Link to="/dashboard/bookings" className="section-link">
              All bookings
            </Link>
          </div>
          {bookings.error ? (
            <ErrorMessage message={bookings.error} onRetry={bookings.reload} />
          ) : bookings.loading ? (
            <Loader />
          ) : upcoming.length === 0 ? (
            <EmptyState
              title="No upcoming rentals"
              message="Find a car you like and send a request."
              action={
                <Link to="/cars" className="btn btn-primary btn-sm">
                  Browse cars
                </Link>
              }
            />
          ) : (
            <div className="stack">
              {upcoming.map((b) => (
                <Link key={b.id} to={`/dashboard/bookings/${b.id}`} className="booking-card" style={{ textDecoration: 'none', display: 'block' }}>
                  <div className="row-between" style={{ marginBottom: 12 }}>
                    <strong style={{ color: '#fff', fontFamily: 'var(--font-display)', fontSize: 22 }}>Booking #{b.id}</strong>
                    <StatusBadge status={b.bookingStatus} />
                  </div>
                  <div className="booking-car">
                    <img src={fileUrl(b.items[0]?.carImage ?? null) ?? FALLBACK_CAR_IMAGE} alt="" />
                    <div>
                      <strong>
                        {b.items[0]?.carName}
                        {b.items.length > 1 ? ` +${b.items.length - 1}` : ''}
                      </strong>
                      <span>{formatDateTime(b.items[0]?.startDate)}</span>
                    </div>
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <BookingStatusTimeline booking={b} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              Latest updates {unreadCount > 0 && <span className="nav-count">{unreadCount}</span>}
            </h2>
            <Link to="/dashboard/notifications" className="section-link">
              All
            </Link>
          </div>
          {notifications.loading ? (
            <Loader />
          ) : !notifications.data?.length ? (
            <EmptyState title="All quiet" message="We’ll let you know when something changes." />
          ) : (
            notifications.data.slice(0, 5).map((n) => (
              <div key={n.id} className={`notification ${n.isRead ? '' : 'unread'}`}>
                <div className="notification-body">
                  <h4>{n.title}</h4>
                  <p>{n.message}</p>
                </div>
                <time dateTime={n.createdAt}>{timeAgo(n.createdAt)}</time>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  )
}
