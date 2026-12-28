import { getReportSummary } from '../../api/reportApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import Table from '../../components/common/Table'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { formatPrice } from '../../utils/formatPrice'

// Shows numbers as horizontal bars.
function HBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div>
      {rows.map((r) => (
        <div key={r.label} className="hbar">
          <span>{r.label}</span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <strong>{r.value}</strong>
        </div>
      ))}
    </div>
  )
}

// The page with the reports and the charts.
export default function AdminReportsPage() {
  const summary = useLiveFetch(getReportSummary)
  if (summary.loading && !summary.data) return <Loader />
  if (summary.error || !summary.data) return <ErrorMessage message={summary.error ?? ''} onRetry={summary.reload} />
  const s = summary.data
  const maxRevenue = Math.max(1, ...s.revenueByMonth.map((m) => m.amount))
  const fleetInUse = s.totalCars === 0 ? 0 : Math.round((s.carsRentedNow / s.totalCars) * 100)
  const totalBookings = s.bookingsByStatus.reduce((sum, b) => sum + b.count, 0)

  return (
    <>
      <PageTitle eyebrow="Overview" title="Reports" lead="Revenue, bookings and fleet at a glance." actions={<button type="button" className="icon-btn" onClick={() => window.print()}>Print</button>} />
      <div className="stats-grid">
        <div className="stat-card">
          <span>Total revenue</span>
          <strong>{formatPrice(s.totalRevenue)}</strong>
        </div>
        <div className="stat-card">
          <span>Bookings</span>
          <strong>{totalBookings}</strong>
        </div>
        <div className="stat-card">
          <span>Customers</span>
          <strong>{s.totalCustomers}</strong>
          <small>{s.verifiedCustomers} verified</small>
        </div>
        <div className="stat-card">
          <span>Fleet</span>
          <strong>{s.totalCars}</strong>
          <small>{s.carsUnderMaintenance} under maintenance</small>
        </div>
        <div className="stat-card">
          <span>Fleet in use</span>
          <strong>{fleetInUse}%</strong>
          <small>
            {s.carsRentedNow} of {s.totalCars} cars rented now
          </small>
        </div>
        <div className="stat-card">
          <span>Documents to review</span>
          <strong>{s.pendingVerifications}</strong>
        </div>
      </div>

      <section className="panel">
        <h2 className="panel-title">Revenue, last 6 months</h2>
        <div className="bar-chart" role="img" aria-label="Monthly revenue" style={{ marginTop: 20 }}>
          {s.revenueByMonth.map((m) => (
            <div key={m.month} className="bar">
              <span className="bar-value">{formatPrice(m.amount)}</span>
              <div className="bar-fill" style={{ height: `${(m.amount / maxRevenue) * 80}%` }} />
              <span className="bar-label">{m.month}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid-2" style={{ marginTop: 24 }}>
        <section className="panel">
          <h2 className="panel-title">Bookings by status</h2>
          <div style={{ marginTop: 18 }}>
            <HBars rows={s.bookingsByStatus.map((b) => ({ label: b.status, value: b.count }))} />
          </div>
        </section>
        <section className="panel">
          <h2 className="panel-title">Cars per category</h2>
          <div style={{ marginTop: 18 }}>
            <HBars rows={s.categoryShare.map((c) => ({ label: c.category, value: c.count }))} />
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 24 }}>
        <h2 className="panel-title">Top cars</h2>
        <div style={{ marginTop: 18 }}>
          <Table
            rows={s.topCars}
            rowKey={(c) => c.carName}
            emptyText="No bookings yet."
            columns={[
              { key: 'rank', header: '#', render: (c) => s.topCars.indexOf(c) + 1 },
              { key: 'car', header: 'Car', render: (c) => <span className="strong">{c.carName}</span> },
              { key: 'bookings', header: 'Rentals', render: (c) => c.bookings },
              { key: 'revenue', header: 'Booked value', render: (c) => <span className="strong">{formatPrice(c.revenue)}</span> },
            ]}
          />
        </div>
      </section>
    </>
  )
}
