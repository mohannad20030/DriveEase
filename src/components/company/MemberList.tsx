import type { CompanyMember } from '../../types/company'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'

interface MemberListProps {
  members: CompanyMember[]
  busyId: number | null
  onRemove: (member: CompanyMember) => void
  onRestore: (member: CompanyMember) => void
}

// Shows the members of the company.
export default function MemberList({ members, busyId, onRemove, onRestore }: MemberListProps) {
  return (
    <Table
      rowKey={(member) => member.userId}
      rows={members}
      emptyText="No members yet. Share your company name so drivers can send you a join request."
      columns={[
        { key: 'name', header: 'Name', render: (member) => <span className="strong">{member.fullName}</span> },
        { key: 'contact', header: 'Contact', render: (member) => member.email },
        {
          key: 'verified',
          header: 'Can drive',
          render: (member) => <StatusBadge status={member.isVerified ? 'Verified' : 'Not verified'} />,
        },
        { key: 'status', header: 'Membership', render: (member) => <StatusBadge status={member.membershipStatus} /> },
        {
          key: 'actions',
          header: '',
          render: (member) =>
            member.membershipStatus === 'Active' ? (
              <button type="button" className="icon-btn danger" disabled={busyId === member.userId} onClick={() => onRemove(member)}>
                Remove
              </button>
            ) : (
              <button type="button" className="icon-btn" disabled={busyId === member.userId} onClick={() => onRestore(member)}>
                Re-add
              </button>
            ),
        },
      ]}
    />
  )
}
