import { Link } from 'react-router-dom'
import { Logo } from './Logo'

// The bottom of the website.
export default function Footer() {
  return (
    <footer className="footer">
      <div>
        <Logo tagline />
        <p className="footer-tagline">Rent the right car for every trip. Office pickup or delivery to your door.</p>
      </div>
      <div className="footer-links">
        <Link to="/">Home</Link>
        <Link to="/cars">Explore Cars</Link>
        <Link to="/dashboard/booking/new">My Booking</Link>
        <Link to="/dashboard">Dashboard</Link>
      </div>
      <p className="copyright">© {new Date().getFullYear()} DriveEase. All rights reserved.</p>
    </footer>
  )
}
