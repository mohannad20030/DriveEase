import { Link } from 'react-router-dom'
import { listAllBookings } from '../../api/bookingApi'
import { getReportSummary } from '../../api/reportApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useFetch } from '../../hooks/useFetch'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

export default function AdminDashboardPage() {
  const summary = useFetch(getReportSummary)
  const pending = useFetch(() => listAllBookings({ status: 'Pending', limit: 5 }))

  if (summary.loading && !summary.data) return <Loader />
  if (summary.error || !summary.data) return <ErrorMessage message={summary.error ?? ''} onRetry={summary.reload} />
  const s = summary.data
  const maxRevenue = Math.max(1, ...s.revenueByMonth.map((m) => m.amount))

  return (
    <>
      <PageTitle eyebrow="Admin dashboard" title="Overview" lead="Everything that needs your attention today." />
      <div className="stats-grid">
        <Link to="/admin/bookings" className="stat-card">
          <span>Pending bookings</span>
          <strong>{s.pendingBookings}</strong>
          <small>Waiting for your review</small>
        </Link>
        <Link to="/admin/verifications" className="stat-card">
          <span>Documents to review</span>
          <strong>{s.pendingVerifications}</strong>
        </Link>
        <Link to="/admin/bookings" className="stat-card">
          <span>Approved bookings</span>
          <strong>{s.activeBookings}</strong>
        </Link>
        <Link to="/admin/payments" className="stat-card">
          <span>Revenue</span>
          <strong>{formatPrice(s.totalRevenue)}</strong>
          <small>All paid payments</small>
        </Link>
        <Link to="/admin/customers" className="stat-card">
          <span>Customers</span>
          <strong>{s.totalCustomers}</strong>
          <small>{s.verifiedCustomers} verified</small>
        </Link>
        <Link to="/admin/cars" className="stat-card">
          <span>Fleet</span>
          <strong>{s.totalCars}</strong>
          <small>{s.carsUnderMaintenance} under maintenance</small>
        </Link>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Waiting for approval</h2>
            <Link to="/admin/bookings" className="section-link">
              All
            </Link>
          </div>
          <Table
            loading={pending.loading}
            rows={pending.data?.data ?? null}
            rowKey={(b) => b.id}
            emptyText="No pending bookings. Nice work!"
            columns={[
              { key: 'id', header: '#', render: (b) => <Link to={`/admin/bookings/${b.id}`} className="text-red">#{b.id}</Link> },
              { key: 'customer', header: 'Customer', render: (b) => <span className="strong">{b.companyName ?? b.customerName}</span> },
              { key: 'cars', header: 'Cars', render: (b) => b.items.length },
              { key: 'hold', header: 'Hold ends', render: (b) => formatDateTime(b.holdExpiresAt) },
              { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.bookingStatus} /> },
            ]}
          />
        </section>
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Revenue</h2>
            <Link to="/admin/reports" className="section-link">
              Reports
            </Link>
          </div>
          <div className="bar-chart" role="img" aria-label="Revenue for the last six months">
            {s.revenueByMonth.map((m) => (
              <div key={m.month} className="bar">
                <span className="bar-value">{m.amount ? formatPrice(m.amount) : ''}</span>
                <div className="bar-fill" style={{ height: `${(m.amount / maxRevenue) * 80}%` }} />
                <span className="bar-label">{m.month}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
