import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api/client'
import { getMyCompany, getMyMemberships, requestToJoin, searchCompanies, updateMyCompany } from '../../api/companyApi'
import { getCompanyDocuments, uploadCompanyDocument } from '../../api/verificationApi'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import SearchBar from '../../components/common/SearchBar'
import StatusBadge from '../../components/common/StatusBadge'
import CompanyInfoForm from '../../components/company/CompanyInfoForm'
import DocumentCard from '../../components/documents/DocumentCard'
import DocumentUploadForm from '../../components/documents/DocumentUploadForm'
import { useAuth } from '../../hooks/useAuth'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { CompanyInput } from '../../types/company'
import { COMPANY_DOCUMENT_TYPES } from '../../utils/constants'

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
      <div className="grid-2" style={{ marginTop: 24 }}>
        <section className="panel">
          <h2 className="panel-title">Upload company document</h2>
          <p className="panel-subtitle" style={{ marginTop: 10 }}>
            We need at least one approved registration document before your company can book.
          </p>
          <DocumentUploadForm
            documentTypes={COMPANY_DOCUMENT_TYPES}
            withSide={false}
            onUpload={async (input) => {
              await uploadCompanyDocument(companyId, input)
              toast.show('Company document uploaded.')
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
      </div>
    </>
  )
}

// What a normal customer sees: their companies, and a search to join one.
function MemberView() {
  const toast = useToast()
  const memberships = useLiveFetch(getMyMemberships)
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search)
  const results = useFetch(() => (debounced.trim().length >= 2 ? searchCompanies(debounced) : Promise.resolve([])), [debounced])
  const [joining, setJoining] = useState<number | null>(null)

  // Sends a request to join a company.
  const join = async (companyId: number) => {
    setJoining(companyId)
    try {
      await requestToJoin(companyId)
      toast.show('Request sent. The company manager will review it.')
      memberships.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setJoining(null)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Company"
        title="Join a company"
        lead="Driving for a company? Ask to join it here. Your manager approves the request, and nobody shares a password."
      />
      <section className="panel">
        <h2 className="panel-title">My companies</h2>
        <div style={{ marginTop: 18 }}>
          {memberships.loading && !memberships.data ? (
            <Loader />
          ) : !memberships.data?.length ? (
            <EmptyState title="Not part of a company" message="Search for your company below and send a join request." />
          ) : (
            <div className="requirements">
              {memberships.data.map((m) => (
                <div key={m.companyId} className="requirement">
                  <strong>{m.companyName}</strong>
                  <StatusBadge status={m.membershipStatus} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">Find your company</h2>
        <div className="stack" style={{ marginTop: 18 }}>
          <SearchBar value={search} onChange={setSearch} placeholder="Type the company name…" />
          {debounced.trim().length >= 2 &&
            (results.loading ? (
              <Loader />
            ) : !results.data?.length ? (
              <p className="muted">No company found with that name.</p>
            ) : (
              <div className="requirements">
                {results.data.map((c) => {
                  const existing = memberships.data?.find((m) => m.companyId === c.id)
                  const blocked = existing && (existing.membershipStatus === 'Pending' || existing.membershipStatus === 'Active')
                  return (
                    <div key={c.id} className="requirement">
                      <div>
                        <strong>{c.companyName}</strong>
                        <span className="cell-sub">{c.address ?? ''}</span>
                      </div>
                      {blocked ? (
                        <StatusBadge status={existing.membershipStatus} />
                      ) : (
                        <Button size="sm" onClick={() => join(c.id)} loading={joining === c.id}>
                          Request to join
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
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
