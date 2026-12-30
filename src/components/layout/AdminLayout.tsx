import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { getReportSummary } from '../../api/reportApi'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import Button from '../common/Button'
import AdminTasksLink from './AdminTasksLink'
import { Logo } from './Logo'
import { ScrollToTop } from './PublicLayout'
import Sidebar, { type SidebarGroup } from './Sidebar'

// The frame of the admin pages: the menu, with the number of waiting tasks.
export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const summary = useLiveFetch(getReportSummary, [location.pathname])

  // Logs the admin out and opens the login page.
  const onLogout = async () => {
    try {
      await logout()
      navigate('/login')
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    }
  }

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
        { to: '/admin/deliveries', label: 'Pickup & delivery', count: summary.data?.bookingsToHandOver },
        { to: '/admin/payments', label: 'Payments', count: summary.data?.pendingPayments },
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
          <AdminTasksLink summary={summary.data} />
          <Link to="/" className="icon-btn">
            View site
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={onLogout}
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
