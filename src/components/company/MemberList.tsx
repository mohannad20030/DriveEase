import type { CompanyMember, MembershipStatus } from '../../types/company'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'

const STATUS_NAMES: Record<MembershipStatus, string> = {
  Pending: 'Invited',
  Active: 'Active',
  Rejected: 'Declined',
  Removed: 'Removed',
}

interface MemberListProps {
  members: CompanyMember[]
  busyId: number | null
  onRemove: (member: CompanyMember) => void
  onInviteAgain: (member: CompanyMember) => void
}

// Shows the members of the company and the people it invited.
export default function MemberList({ members, busyId, onRemove, onInviteAgain }: MemberListProps) {
  return (
    <Table
      rowKey={(member) => member.userId}
      rows={members}
      emptyText="No members yet. Invite your first driver above."
      columns={[
        { key: 'name', header: 'Name', render: (member) => <span className="strong">{member.fullName}</span> },
        { key: 'contact', header: 'Contact', render: (member) => member.email },
        {
          key: 'verified',
          header: 'Can drive',
          render: (member) => <StatusBadge status={member.isVerified ? 'Verified' : 'Not verified'} />,
        },
        { key: 'status', header: 'Membership', render: (member) => <StatusBadge status={STATUS_NAMES[member.membershipStatus]} /> },
        {
          key: 'actions',
          header: '',
          render: (member) =>
            member.membershipStatus === 'Active' || member.membershipStatus === 'Pending' ? (
              <button type="button" className="icon-btn danger" disabled={busyId === member.userId} onClick={() => onRemove(member)}>
                {member.membershipStatus === 'Active' ? 'Remove' : 'Cancel'}
              </button>
            ) : (
              <button type="button" className="icon-btn" disabled={busyId === member.userId} onClick={() => onInviteAgain(member)}>
                Invite again
              </button>
            ),
        },
      ]}
    />
  )
}
