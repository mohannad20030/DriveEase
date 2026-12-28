import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { getUnreadCount } from '../../api/notificationApi'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import Footer from './Footer'
import Navbar from './Navbar'

// Goes to the top of the page when the page changes.
export function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

// The frame of the public pages: the menu, the page and the footer.
export default function PublicLayout() {
  const { user, isAdmin } = useAuth()
  const isCustomer = user !== null && !isAdmin
  const unread = useLiveFetch(() => (isCustomer ? getUnreadCount() : Promise.resolve(0)), [isCustomer])

  return (
    <>
      <ScrollToTop />
      <Navbar unreadNotificationCount={unread.data} />
      <main>
        <Outlet />
      </main>
      <Footer />
    </>
  )
}
