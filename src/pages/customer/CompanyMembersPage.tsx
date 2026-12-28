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
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { CompanyMember, MembershipStatus } from '../../types/company'

// The page where a company manages its members and drivers.
export default function CompanyMembersPage() {
  const { isCompanyManager } = useAuth()
  const toast = useToast()
  const members = useLiveFetch(getMembers)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [removing, setRemoving] = useState<CompanyMember | null>(null)

  if (!isCompanyManager) return <Navigate to="/dashboard/company" replace />

  // Accepts, rejects, removes or restores a member.
  const setStatus = async (member: CompanyMember, status: MembershipStatus, message: string) => {
    setBusyId(member.userId)
    try {
      await updateMemberStatus(member.userId, status)
      members.reload()
      toast.show(message)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
      setRemoving(null)
    }
  }

  const people = (members.data ?? []).filter((member) => !member.isOwner)
  const requests = people.filter((member) => member.membershipStatus === 'Pending')
  const drivers = people.filter((member) => member.membershipStatus !== 'Pending')

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Members & drivers"
        lead="Only you can see this list. Accept people with a normal account, then choose them as drivers when you book."
      />
      {members.error ? (
        <ErrorMessage message={members.error} onRetry={members.reload} />
      ) : members.loading && !members.data ? (
        <Loader />
      ) : (
        <>
          <section className="panel">
            <h2 className="panel-title">
              Join requests {requests.length > 0 && <span className="nav-count">{requests.length}</span>}
            </h2>
            <div style={{ marginTop: 18 }}>
              <JoinRequestList
                requests={requests}
                busyId={busyId}
                onDecide={(member, accept) =>
                  accept
                    ? setStatus(member, 'Active', `${member.fullName} joined your company.`)
                    : setStatus(member, 'Rejected', 'Request rejected.')
                }
              />
            </div>
          </section>
          <section className="panel">
            <h2 className="panel-title">Members</h2>
            <div style={{ marginTop: 18 }}>
              <MemberList
                members={drivers}
                busyId={busyId}
                onRemove={setRemoving}
                onRestore={(member) => setStatus(member, 'Active', `${member.fullName} is a member again.`)}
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
        loading={busyId !== null}
        onConfirm={() => removing && setStatus(removing, 'Removed', 'Member removed.')}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}
