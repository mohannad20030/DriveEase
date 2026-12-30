import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { getMe } from '../../api/authApi'
import { getUnreadCount } from '../../api/notificationApi'
import { useAuth } from '../../hooks/useAuth'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { useFavorites } from '../../hooks/useFavorites'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import Footer from './Footer'
import Navbar from './Navbar'
import { ScrollToTop } from './PublicLayout'
import Sidebar, { type SidebarGroup } from './Sidebar'

// The frame of the customer pages: the menu, with the number of unread notifications.
export default function CustomerLayout() {
  const { user, isCompanyManager, setUser } = useAuth()
  const { items } = useBookingDraft()
  const favorites = useFavorites()
  const location = useLocation()
  const unread = useLiveFetch(getUnreadCount, [location.pathname])

  useEffect(() => {
    if (unread.data === null) return
    getMe().then(setUser).catch(() => undefined)
  }, [unread.data, setUser])

  if (!user) return null

  const groups: SidebarGroup[] = [
    {
      title: 'My account',
      links: [
        { to: '/dashboard', label: 'Overview', end: true },
        { to: '/dashboard/profile', label: 'Profile' },
        { to: '/dashboard/documents', label: isCompanyManager ? 'Driver documents' : 'Documents' },
        { to: '/dashboard/favorites', label: `Favorites (${favorites.cars.length})` },
        { to: '/dashboard/notifications', label: 'Notifications', count: unread.data ?? 0 },
      ],
    },
    {
      title: 'Rentals',
      links: [
        { to: '/dashboard/booking/new', label: 'New booking', count: items.length },
        { to: '/dashboard/bookings', label: 'My bookings' },
        { to: '/dashboard/payments', label: 'Payments' },
        { to: '/dashboard/invoices', label: 'Invoices' },
      ],
    },
    {
      title: 'Company',
      links: isCompanyManager
        ? [
            { to: '/dashboard/company', label: 'Company info', end: true },
            { to: '/dashboard/company/members', label: 'Members & drivers' },
          ]
        : [{ to: '/dashboard/company', label: 'Company invitations', end: true }],
    },
  ]

  return (
    <>
      <ScrollToTop />
      <Navbar unreadNotificationCount={unread.data} />
      <div className="dash">
        <Sidebar
          user={user}
          subtitle={isCompanyManager ? 'Company manager' : user.isVerified ? 'Verified customer' : 'Not verified yet'}
          groups={groups}
        />
        <main className="dash-main">
          <Outlet />
        </main>
      </div>
      <Footer />
    </>
  )
}
