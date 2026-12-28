import type { CompanyMember } from '../../types/company'
import EmptyState from '../common/EmptyState'
import StatusBadge from '../common/StatusBadge'

interface JoinRequestListProps {
  requests: CompanyMember[]
  busyId: number | null
  onDecide: (member: CompanyMember, approve: boolean) => void
}

// Shows the people who asked to join the company.
export default function JoinRequestList({ requests, busyId, onDecide }: JoinRequestListProps) {
  if (!requests.length) {
    return <EmptyState icon="✓" title="No pending requests" message="When someone asks to join your company, you’ll see them here." />
  }
  return (
    <div className="requirements">
      {requests.map((member) => (
        <div key={member.userId} className="requirement">
          <div>
            <strong>{member.fullName}</strong>
            <span className="cell-sub">
              {member.email} · <StatusBadge status={member.isVerified ? 'Verified' : 'Not verified'} />
            </span>
          </div>
          <div className="table-actions">
            <button type="button" className="icon-btn success" disabled={busyId === member.userId} onClick={() => onDecide(member, true)}>
              Approve
            </button>
            <button type="button" className="icon-btn danger" disabled={busyId === member.userId} onClick={() => onDecide(member, false)}>
              Reject
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
