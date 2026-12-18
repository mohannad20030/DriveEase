import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { listCustomers, type CustomerQuery } from '../../api/userApi'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { updateUserStatus } from '../../api/userApi'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { AccountStatus, User } from '../../types/user'
import { ACCOUNT_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDate } from '../../utils/formatDate'

export default function AdminCustomersPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Omit<CustomerQuery, 'search' | 'page'>>({ status: '', customerType: '', verified: '' })
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const customers = useFetch(
    () => listCustomers({ ...filters, search: debounced, page, limit: TABLE_PAGE_SIZE }),
    [debounced, page, JSON.stringify(filters)],
  )
  const [pendingChange, setPendingChange] = useState<{ user: User; status: AccountStatus } | null>(null)
  const [saving, setSaving] = useState(false)

  const apply = async () => {
    if (!pendingChange) return
    setSaving(true)
    try {
      await updateUserStatus(pendingChange.user.id, pendingChange.status)
      toast.show(`${pendingChange.user.fullName} is now ${pendingChange.status.toLowerCase()}.`)
      setPendingChange(null)
      customers.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const setFilter = (key: keyof typeof filters) => (e: { target: { value: string } }) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }))
    setPage(1)
  }

  return (
    <>
      <PageTitle eyebrow="Customers" title="Customer accounts" lead="Activate, suspend or deactivate accounts." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Name, email or phone…" />
        <Select aria-label="Account status" placeholder="All statuses" value={filters.status} options={ACCOUNT_STATUSES} onChange={setFilter('status')} />
        <Select aria-label="Customer type" placeholder="All types" value={filters.customerType} options={['Individual', 'Company']} onChange={setFilter('customerType')} />
        <Select
          aria-label="Verification"
          placeholder="Verified or not"
          value={filters.verified}
          options={[{ value: 'yes', label: 'Verified' }, { value: 'no', label: 'Not verified' }]}
          onChange={setFilter('verified')}
        />
      </div>
      {customers.error ? (
        <ErrorMessage message={customers.error} onRetry={customers.reload} />
      ) : (
        <>
          <Table
            loading={customers.loading}
            rows={customers.data?.data ?? null}
            rowKey={(u) => u.id}
            emptyText="No customers match these filters."
            columns={[
              { key: 'name', header: 'Customer', render: (u) => <><span className="strong">{u.fullName}</span><span className="cell-sub">{u.email}</span></> },
              { key: 'phone', header: 'Phone', render: (u) => u.phone ?? '—' },
              { key: 'type', header: 'Type', render: (u) => u.customerType ?? '—' },
              { key: 'verified', header: 'Verification', render: (u) => <StatusBadge status={u.isVerified ? 'Verified' : 'Not verified'} /> },
              { key: 'joined', header: 'Joined', render: (u) => formatDate(u.createdAt) },
              { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.accountStatus} /> },
              {
                key: 'actions',
                header: 'Change status',
                render: (u) => (
                  <Select
                    aria-label={`Change status of ${u.fullName}`}
                    value={u.accountStatus}
                    options={ACCOUNT_STATUSES}
                    onChange={(e) => setPendingChange({ user: u, status: e.target.value as AccountStatus })}
                    style={{ minWidth: 150, padding: '8px 40px 8px 12px' }}
                  />
                ),
              },
            ]}
          />
          {customers.data && <Pagination page={customers.data.page} totalPages={customers.data.totalPages} total={customers.data.total} onChange={setPage} />}
        </>
      )}
      <ConfirmDialog
        open={Boolean(pendingChange)}
        title="Change account status?"
        message={`${pendingChange?.user.fullName ?? ''} will be set to “${pendingChange?.status ?? ''}”. ${
          pendingChange?.status === 'Suspended' || pendingChange?.status === 'Deactivated' ? 'They won’t be able to log in or book.' : ''
        }`}
        confirmText="Change status"
        danger={pendingChange?.status === 'Suspended' || pendingChange?.status === 'Deactivated'}
        loading={saving}
        onConfirm={apply}
        onCancel={() => setPendingChange(null)}
      />
    </>
  )
}
