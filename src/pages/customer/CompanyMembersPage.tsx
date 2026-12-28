import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { getMembers, inviteDriver, removeMember } from '../../api/companyApi'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import InviteDriverForm from '../../components/company/InviteDriverForm'
import MemberList from '../../components/company/MemberList'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { CompanyMember } from '../../types/company'

// The page where a company manages its members and drivers.
export default function CompanyMembersPage() {
  const { isCompanyManager } = useAuth()
  const toast = useToast()
  const members = useLiveFetch(getMembers)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [removing, setRemoving] = useState<CompanyMember | null>(null)

  if (!isCompanyManager) return <Navigate to="/dashboard/company" replace />

  // Sends an invitation to this email.
  const invite = async (email: string) => {
    const driver = await inviteDriver(email)
    toast.show(`Invitation sent to ${driver.fullName}.`)
    members.reload()
  }

  // Invites a person again who left or declined.
  const inviteAgain = async (member: CompanyMember) => {
    if (!member.email) return
    setBusyId(member.userId)
    try {
      await invite(member.email)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  // Removes the chosen member, or cancels their invitation.
  const remove = async () => {
    if (!removing) return
    setBusyId(removing.userId)
    try {
      await removeMember(removing.userId)
      members.reload()
      toast.show(isInvitation ? 'Invitation cancelled.' : 'Member removed.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
      setRemoving(null)
    }
  }

  const people = (members.data ?? []).filter((member) => !member.isOwner)
  const isInvitation = removing?.membershipStatus === 'Pending'

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Members & drivers"
        lead="Only you can see this list. Invite people by email. When they accept, you can choose them as drivers."
      />
      {members.error ? (
        <ErrorMessage message={members.error} onRetry={members.reload} />
      ) : members.loading && !members.data ? (
        <Loader />
      ) : (
        <>
          <section className="panel">
            <h2 className="panel-title">Invite a driver</h2>
            <div style={{ marginTop: 18 }}>
              <InviteDriverForm onInvite={invite} />
            </div>
          </section>
          <section className="panel">
            <h2 className="panel-title">Members</h2>
            <div style={{ marginTop: 18 }}>
              <MemberList
                members={people}
                busyId={busyId}
                onRemove={setRemoving}
                onInviteAgain={inviteAgain}
              />
            </div>
          </section>
        </>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title={isInvitation ? 'Cancel the invitation?' : 'Remove member?'}
        message={
          isInvitation
            ? `${removing?.fullName ?? ''} won’t be able to accept it anymore.`
            : `${removing?.fullName ?? ''} won’t be able to drive your company’s rentals anymore.`
        }
        confirmText={isInvitation ? 'Cancel invitation' : 'Remove'}
        danger
        loading={busyId !== null}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}
