import type { CompanyMember } from '../../types/company'
import EmptyState from '../common/EmptyState'
import StatusBadge from '../common/StatusBadge'

interface JoinRequestListProps {
  requests: CompanyMember[]
  busyId: number | null
  onDecide: (member: CompanyMember, approve: boolean) => void
}

export default function JoinRequestList({ requests, busyId, onDecide }: JoinRequestListProps) {
  if (!requests.length) {
    return <EmptyState icon="✓" title="No pending requests" message="When someone asks to join your company, you’ll see them here." />
  }
  return (
    <div className="requirements">
      {requests.map((m) => (
        <div key={m.id} className="requirement">
          <div>
            <strong>{m.fullName}</strong>
            <span className="cell-sub">
              {m.email} · <StatusBadge status={m.isVerified ? 'Verified' : 'Not verified'} />
            </span>
          </div>
          <div className="table-actions">
            <button type="button" className="icon-btn success" disabled={busyId === m.id} onClick={() => onDecide(m, true)}>
              Approve
            </button>
            <button type="button" className="icon-btn danger" disabled={busyId === m.id} onClick={() => onDecide(m, false)}>
              Reject
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
