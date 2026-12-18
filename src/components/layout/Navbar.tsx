import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { Logo } from './Logo'

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth()
  const { items } = useBookingDraft()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  const onLogout = () => {
    logout()
    navigate('/')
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
