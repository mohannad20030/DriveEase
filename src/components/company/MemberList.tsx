import type { CompanyMember } from '../../types/company'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'

interface MemberListProps {
  members: CompanyMember[]
  busyId: number | null
  onRemove: (member: CompanyMember) => void
  onRestore: (member: CompanyMember) => void
}

export default function MemberList({ members, busyId, onRemove, onRestore }: MemberListProps) {
  return (
    <Table
      rowKey={(m) => m.id}
      rows={members}
      emptyText="No members yet. Share your company name so drivers can send you a join request."
      columns={[
        { key: 'name', header: 'Name', render: (m) => <span className="strong">{m.fullName}</span> },
        { key: 'contact', header: 'Contact', render: (m) => <>{m.email}<span className="cell-sub">{m.phone ?? ''}</span></> },
        {
          key: 'verified',
          header: 'Can drive',
          render: (m) => <StatusBadge status={m.isVerified ? 'Verified' : 'Not verified'} />,
        },
        { key: 'status', header: 'Membership', render: (m) => <StatusBadge status={m.membershipStatus} /> },
        {
          key: 'actions',
          header: '',
          render: (m) =>
            m.membershipStatus === 'Active' ? (
              <button type="button" className="icon-btn danger" disabled={busyId === m.id} onClick={() => onRemove(m)}>
                Remove
              </button>
            ) : (
              <button type="button" className="icon-btn" disabled={busyId === m.id} onClick={() => onRestore(m)}>
                Re-add
              </button>
            ),
        },
      ]}
    />
  )
}
