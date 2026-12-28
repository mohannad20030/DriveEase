import { Link } from 'react-router-dom'
import type { ReportSummary } from '../../types/notification'

// Shows how many tasks wait for the admin.
export default function AdminTasksLink({ summary }: { summary: ReportSummary | null }) {
  if (!summary) return null

  const tasks =
    summary.pendingVerifications + summary.pendingBookings + summary.pendingPayments + summary.bookingsToHandOver

  if (tasks === 0) return null

  return (
    <Link to="/admin" className="icon-btn admin-tasks">
      To do
      <span className="nav-count">{tasks}</span>
    </Link>
  )
}
