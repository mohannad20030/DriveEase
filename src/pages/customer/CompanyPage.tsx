import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { answerInvitation, getMyCompany, getMyMemberships, updateMyCompany } from '../../api/companyApi'
import { getCompanyDocuments, uploadCompanyDocument } from '../../api/verificationApi'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import CompanyInfoForm from '../../components/company/CompanyInfoForm'
import DocumentCard from '../../components/documents/DocumentCard'
import DocumentUploadList, { type RequiredDocument } from '../../components/documents/DocumentUploadList'
import { useAuth } from '../../hooks/useAuth'
import { useFetch } from '../../hooks/useFetch'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { CompanyInput, MyMembership } from '../../types/company'
import { COMPANY_DOCUMENT_TYPES } from '../../utils/constants'

const REQUIRED_DOCUMENTS: RequiredDocument[] = COMPANY_DOCUMENT_TYPES.map((documentType) => ({
  documentType,
  documentSide: null,
}))

interface ManagerViewProps {
  companyId: number
}

// What the owner of a company sees: its details and its documents.
function ManagerView({ companyId }: ManagerViewProps) {
  const toast = useToast()
  const { refreshUser } = useAuth()
  const company = useFetch(getMyCompany)
  const documents = useLiveFetch(() => getCompanyDocuments(companyId), [companyId])
  const [saving, setSaving] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})

  // Saves the details of the company.
  const save = async (input: CompanyInput) => {
    setSaving(true)
    setServerErrors({})
    try {
      company.setData(await updateMyCompany(input))
      toast.show('Company information saved.')
    } catch (err) {
      if (err instanceof ApiError && err.details) setServerErrors(err.details)
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title={company.data?.companyName ?? 'My company'}
        lead="Your company is verified when we approve one of its documents. Then you can book cars."
        actions={
          <Link to="/dashboard/company/members" className="btn btn-secondary btn-sm">
            Members & drivers
          </Link>
        }
      />
      <section className="panel">
        <h2 className="panel-title">Company information</h2>
        <div style={{ marginTop: 20 }}>
          {company.error ? (
            <ErrorMessage message={company.error} onRetry={company.reload} />
          ) : company.loading || !company.data ? (
            <Loader />
          ) : (
            <CompanyInfoForm company={company.data} saving={saving} serverErrors={serverErrors} onSave={save} />
          )}
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">Upload company documents</h2>
        <p className="panel-subtitle" style={{ marginTop: 10 }}>
          We need at least one approved registration document before your company can book. Choose your files, then confirm the upload once.
        </p>
        <DocumentUploadList
          requiredDocuments={REQUIRED_DOCUMENTS}
          uploadedDocuments={documents.data ?? []}
          onUpload={(input) => uploadCompanyDocument(companyId, input)}
          onFinished={(sentCount) => {
            if (sentCount > 0) toast.show(`${sentCount} document${sentCount === 1 ? '' : 's'} sent. We’ll review them soon.`)
            documents.reload()
            refreshUser()
          }}
        />
      </section>
      <section className="panel">
        <h2 className="panel-title">Company documents</h2>
        <div style={{ marginTop: 18 }}>
          {documents.loading && !documents.data ? (
            <Loader />
          ) : !documents.data?.length ? (
            <EmptyState title="No documents yet" message="Upload your commercial registration to get verified." />
          ) : (
            <div className="doc-grid">
              {documents.data.map((d) => (
                <DocumentCard key={d.id} document={d} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}

// What a normal customer sees: the invitations of companies, and the companies they drive for.
function MemberView() {
  const toast = useToast()
  const memberships = useLiveFetch(getMyMemberships)
  const [answeringId, setAnsweringId] = useState<number | null>(null)

  const invitations = (memberships.data ?? []).filter((membership) => membership.membershipStatus === 'Pending')
  const companies = (memberships.data ?? []).filter((membership) => membership.membershipStatus === 'Active')

  // Accepts or declines an invitation.
  const answer = async (membership: MyMembership, accept: boolean) => {
    setAnsweringId(membership.companyId)
    try {
      await answerInvitation(membership.companyId, accept)
      toast.show(accept ? `You are now a driver of ${membership.companyName}.` : 'Invitation declined.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setAnsweringId(null)
      memberships.reload()
    }
  }

  if (memberships.error) return <ErrorMessage message={memberships.error} onRetry={memberships.reload} />
  if (!memberships.data) return <Loader />

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Company invitations"
        lead="A company can invite you to become one of its drivers. You choose if you want to join."
      />
      <section className="panel">
        <h2 className="panel-title">
          Invitations {invitations.length > 0 && <span className="nav-count">{invitations.length}</span>}
        </h2>
        <div style={{ marginTop: 18 }}>
          {invitations.length === 0 ? (
            <EmptyState title="No invitations" message="Give your company the email of your account, so it can invite you." />
          ) : (
            <div className="requirements">
              {invitations.map((membership) => (
                <div key={membership.companyId} className="requirement">
                  <div>
                    <strong>{membership.companyName}</strong>
                    <span className="cell-sub">invites you to become a driver</span>
                  </div>
                  <div className="table-actions">
                    <Button size="sm" loading={answeringId === membership.companyId} onClick={() => answer(membership, true)}>
                      Accept
                    </Button>
                    <Button size="sm" variant="secondary" disabled={answeringId === membership.companyId} onClick={() => answer(membership, false)}>
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">Companies I drive for</h2>
        <div style={{ marginTop: 18 }}>
          {companies.length === 0 ? (
            <p className="muted">You don’t drive for a company yet.</p>
          ) : (
            <div className="requirements">
              {companies.map((membership) => (
                <div key={membership.companyId} className="requirement">
                  <strong>{membership.companyName}</strong>
                  <StatusBadge status="Active" />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}

// Shows the page of the owner or of the member, depending on the user.
export default function CompanyPage() {
  const { user } = useAuth()
  const companyId = user?.companyId

  if (companyId) return <ManagerView companyId={companyId} />
  return <MemberView />
}
