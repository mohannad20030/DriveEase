import { Link } from 'react-router-dom'

// What we show when the address does not exist.
export default function NotFoundPage() {
  return (
    <section className="not-found">
      <span className="code" aria-hidden="true">
        404
      </span>
      <h1>Wrong turn</h1>
      <p>The page you’re looking for doesn’t exist or was moved.</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <Link to="/" className="btn btn-primary">
          Back home
        </Link>
        <Link to="/cars" className="btn btn-secondary">
          Browse cars
        </Link>
      </div>
    </section>
  )
}
