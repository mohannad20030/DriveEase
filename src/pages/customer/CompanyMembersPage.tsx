import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { getMembers, updateMemberStatus } from '../../api/companyApi'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import JoinRequestList from '../../components/company/JoinRequestList'
import MemberList from '../../components/company/MemberList'
import { useAuth } from '../../hooks/useAuth'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { CompanyMember, MembershipStatus } from '../../types/company'

export default function CompanyMembersPage() {
  const { isCompanyManager } = useAuth()
  const toast = useToast()
  const members = useFetch(getMembers)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [removing, setRemoving] = useState<CompanyMember | null>(null)

  if (!isCompanyManager) return <Navigate to="/dashboard/company" replace />

  const setStatus = async (member: CompanyMember, status: MembershipStatus, message: string) => {
    setBusyId(member.id)
    try {
      const updated = await updateMemberStatus(member.id, status)
      members.setData(members.data?.map((m) => (m.id === updated.id ? updated : m)) ?? null)
      toast.show(message)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
      setRemoving(null)
    }
  }

  const pending = members.data?.filter((m) => m.membershipStatus === 'Pending') ?? []
  const others = members.data?.filter((m) => m.membershipStatus !== 'Pending') ?? []

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Members & drivers"
        lead="Approve the people who drive for your company. Only verified members can be assigned to bookings."
      />
      {members.error ? (
        <ErrorMessage message={members.error} onRetry={members.reload} />
      ) : members.loading && !members.data ? (
        <Loader />
      ) : (
        <>
          <section className="panel">
            <h2 className="panel-title">Join requests {pending.length > 0 && <span className="nav-count">{pending.length}</span>}</h2>
            <div style={{ marginTop: 18 }}>
              <JoinRequestList
                requests={pending}
                busyId={busyId}
                onDecide={(m, approve) =>
                  setStatus(m, approve ? 'Active' : 'Rejected', approve ? `${m.fullName} joined your company.` : 'Request rejected.')
                }
              />
            </div>
          </section>
          <section className="panel">
            <h2 className="panel-title">Members</h2>
            <div style={{ marginTop: 18 }}>
              <MemberList
                members={others}
                busyId={busyId}
                onRemove={setRemoving}
                onRestore={(m) => setStatus(m, 'Active', `${m.fullName} is a member again.`)}
              />
            </div>
          </section>
        </>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove member?"
        message={`${removing?.fullName ?? ''} won’t be able to drive your company’s rentals anymore.`}
        confirmText="Remove"
        danger
        loading={busyId === removing?.id}
        onConfirm={() => removing && setStatus(removing, 'Removed', 'Member removed.')}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}
