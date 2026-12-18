import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { getUnreadCount } from '../../api/notificationApi'
import { getReportSummary } from '../../api/reportApi'
import { useAuth } from '../../hooks/useAuth'
import { useFetch } from '../../hooks/useFetch'
import Button from '../common/Button'
import { Logo } from './Logo'
import { ScrollToTop } from './PublicLayout'
import Sidebar, { type SidebarGroup } from './Sidebar'

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const summary = useFetch(getReportSummary, [location.pathname])
  const unread = useFetch(getUnreadCount, [location.pathname])

  if (!user) return null

  const groups: SidebarGroup[] = [
    { title: 'Overview', links: [{ to: '/admin', label: 'Dashboard', end: true }, { to: '/admin/reports', label: 'Reports' }] },
    {
      title: 'Customers',
      links: [
        { to: '/admin/customers', label: 'Customers' },
        { to: '/admin/verifications', label: 'Verifications', count: summary.data?.pendingVerifications },
      ],
    },
    {
      title: 'Fleet',
      links: [
        { to: '/admin/cars', label: 'Cars' },
        { to: '/admin/categories', label: 'Categories' },
        { to: '/admin/features', label: 'Features' },
        { to: '/admin/maintenance', label: 'Maintenance' },
      ],
    },
    {
      title: 'Rentals',
      links: [
        { to: '/admin/bookings', label: 'Bookings', count: summary.data?.pendingBookings },
        { to: '/admin/deliveries', label: 'Pickup & delivery' },
        { to: '/admin/payments', label: 'Payments' },
        { to: '/admin/invoices', label: 'Invoices' },
      ],
    },
    { title: 'System', links: [{ to: '/admin/activity-logs', label: 'Activity logs' }] },
  ]

  return (
    <>
      <ScrollToTop />
      <header className="admin-topbar">
        <div className="row">
          <Logo to="/admin" />
          <span className="admin-badge">Admin</span>
        </div>
        <div className="row">
          <Link to="/" className="icon-btn">
            View site
          </Link>
          {Boolean(unread.data) && <span className="nav-count">{unread.data}</span>}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              logout()
              navigate('/login')
            }}
          >
            Logout
          </Button>
        </div>
      </header>
      <div className="dash admin">
        <Sidebar user={user} subtitle="Administrator" groups={groups} />
        <main className="dash-main">
          <Outlet />
        </main>
      </div>
    </>
  )
}
