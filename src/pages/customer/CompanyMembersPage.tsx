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

type MemberLike = CompanyMember & { userId?: number }

function getMemberKey(member: MemberLike): number | undefined {
  return member.userId ?? member.id
}

function normalizeMembers(raw: unknown): CompanyMember[] {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object') {
    const obj = raw as { members?: unknown; data?: unknown }
    if (Array.isArray(obj.members)) return obj.members
    if (Array.isArray(obj.data)) return obj.data
    if (obj.data && typeof obj.data === 'object') {
      const nested = (obj.data as { members?: unknown }).members
      if (Array.isArray(nested)) return nested
    }
  }
  return []
}

function unwrapUpdatedMember(raw: unknown): MemberLike | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as { membership?: unknown; member?: unknown; data?: unknown }
  if (record.membership && typeof record.membership === 'object') {
    return record.membership as MemberLike
  }
  if (record.member && typeof record.member === 'object') {
    return record.member as MemberLike
  }
  if (record.data && typeof record.data === 'object') {
    const nested = record.data as { membership?: unknown }
    if (nested.membership && typeof nested.membership === 'object') {
      return nested.membership as MemberLike
    }
    return record.data as MemberLike
  }
  return raw as MemberLike
}

export default function CompanyMembersPage() {
  const { isCompanyManager } = useAuth()
  const toast = useToast()
  const members = useLiveFetch(getMembers)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [removing, setRemoving] = useState<CompanyMember | null>(null)

  if (!isCompanyManager) return <Navigate to="/dashboard/company" replace />

  const memberList = normalizeMembers(members.data)

  const setStatus = async (member: CompanyMember, status: MembershipStatus, message: string) => {
    const memberId = getMemberKey(member)
    if (memberId == null) return

    setBusyId(memberId)
    try {
      const response = await updateMemberStatus(memberId, status)
      const updated = unwrapUpdatedMember(response)
      const updatedKey = updated ? getMemberKey(updated) : memberId

      const nextList = memberList.map((m) => {
        const currentKey = getMemberKey(m)
        if (currentKey !== updatedKey && currentKey !== memberId) return m
        return {
          ...m,
          ...(updated ?? {}),
          membershipStatus: updated?.membershipStatus ?? status,
        }
      })

      members.setData(nextList)
      toast.show(message)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
      setRemoving(null)
    }
  }

  const pending = memberList.filter((m) => m.membershipStatus === 'Pending')
  const others = memberList.filter((m) => m.membershipStatus !== 'Pending')
  const removingId = removing ? (getMemberKey(removing) ?? null) : null

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Members & drivers"
        lead="Approve the people who drive for your company. Only verified members can be assigned to bookings."
      />
      {members.error ? (
        <ErrorMessage message={members.error} onRetry={members.reload} />
      ) : members.loading && memberList.length === 0 ? (
        <Loader />
      ) : (
        <>
          <section className="panel">
            <h2 className="panel-title">
              Join requests {pending.length > 0 && <span className="nav-count">{pending.length}</span>}
            </h2>
            <div style={{ marginTop: 18 }}>
              <JoinRequestList
                requests={pending}
                busyId={busyId}
                onDecide={(m, approve) =>
                  setStatus(
                    m,
                    approve ? 'Active' : 'Rejected',
                    approve ? `${m.fullName} joined your company.` : 'Request rejected.',
                  )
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
        loading={busyId !== null && busyId === removingId}
        onConfirm={() => removing && setStatus(removing, 'Removed', 'Member removed.')}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}