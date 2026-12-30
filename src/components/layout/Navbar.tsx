import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { useToast } from '../../hooks/useToast'
import { Logo } from './Logo'

interface NavbarProps {
  unreadNotificationCount?: number | null
}

// The menu at the top of the website.
export default function Navbar({ unreadNotificationCount }: NavbarProps) {
  const { user, isAdmin, logout } = useAuth()
  const { items } = useBookingDraft()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  // Logs the user out and opens the homepage.
  const onLogout = async () => {
    try {
      await logout()
      navigate('/')
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    }
  }

  return (
    <header className={`navbar ${open ? 'open' : ''}`}>
      <Logo />
      <button
        type="button"
        className="nav-toggle"
        aria-expanded={open}
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? '×' : '☰'}
        {!open && Boolean(unreadNotificationCount) && <span className="nav-count">{unreadNotificationCount! > 99 ? '99+' : unreadNotificationCount}</span>}
      </button>
      <nav className="nav-links" aria-label="Main">
        <NavLink to="/" end>
          Home
        </NavLink>
        <NavLink to="/cars">Cars</NavLink>
        {!isAdmin && (
          <NavLink to="/dashboard/booking/new">
            Booking
            {items.length > 0 && <span className="nav-count">{items.length}</span>}
          </NavLink>
        )}
        {user ? (
          <>
            {!isAdmin && (
              <NavLink
                to="/dashboard/notifications"
                className="notification-bell"
                aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                </svg>
                <span className="notification-bell-label">Notifications</span>
                {unreadNotificationCount != null && unreadNotificationCount > 0 && (
                  <span className="nav-count">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </NavLink>
            )}
            <NavLink to={isAdmin ? '/admin' : '/dashboard'} end={false}>
              {isAdmin ? 'Admin' : 'Dashboard'}
            </NavLink>
            <button type="button" onClick={onLogout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink to="/register">Register</NavLink>
          </>
        )}
      </nav>
    </header>
  )
}
