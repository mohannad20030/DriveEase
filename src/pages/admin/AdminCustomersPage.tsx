import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { listCustomers, updateUserStatus, type CustomerQuery } from '../../api/userApi'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import CustomerDetailsModal from '../../components/customers/CustomerDetailsModal'
import { useDebounce } from '../../hooks/useDebounce'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { AccountStatus, User } from '../../types/user'
import { ACCOUNT_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'

// The page with all the customers.
export default function AdminCustomersPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Omit<CustomerQuery, 'search' | 'page'>>({ status: '', customerType: '', verified: '' })
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const customers = useLiveFetch(
    () => listCustomers({ ...filters, search: debounced, page, limit: TABLE_PAGE_SIZE }),
    [debounced, page, JSON.stringify(filters)],
  )
  const [pendingChange, setPendingChange] = useState<{ user: User; status: AccountStatus } | null>(null)
  const [saving, setSaving] = useState(false)
  const [openCustomerId, setOpenCustomerId] = useState<number | null>(null)

  // Saves the new account status of the customer.
  const apply = async () => {
    if (!pendingChange) return
    setSaving(true)
    try {
      await updateUserStatus(pendingChange.user.id, pendingChange.status)
      toast.show(`${pendingChange.user.fullName} is now ${pendingChange.status.toLowerCase()}.`)
      setPendingChange(null)
      customers.reload()
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  // Changes one filter and goes back to page 1.
  const setFilter = (key: keyof typeof filters) => (event: { target: { value: string } }) => {
    setFilters((oldFilters) => ({ ...oldFilters, [key]: event.target.value }))
    setPage(1)
  }

  return (
    <>
      <PageTitle eyebrow="Customers" title="Customer accounts" lead="See a customer’s documents and bookings, or change their account status." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(text) => { setSearch(text); setPage(1) }} placeholder="Name, email or phone…" />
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
            rowKey={(customer) => customer.id}
            emptyText="No customers match these filters."
            columns={[
              { key: 'name', header: 'Customer', render: (customer) => <><span className="strong">{customer.fullName}</span><span className="cell-sub">{customer.email}</span></> },
              { key: 'phone', header: 'Phone', render: (customer) => customer.phone ?? '—' },
              { key: 'type', header: 'Type', render: (customer) => customer.customerType ?? '—' },
              { key: 'verified', header: 'Verification', render: (customer) => <StatusBadge status={customer.isVerified ? 'Verified' : 'Not verified'} /> },
              { key: 'status', header: 'Status', render: (customer) => <StatusBadge status={customer.accountStatus} /> },
              {
                key: 'actions',
                header: 'Change status',
                render: (customer) => (
                  <Select
                    aria-label={`Change status of ${customer.fullName}`}
                    value={customer.accountStatus}
                    options={ACCOUNT_STATUSES}
                    onChange={(event) => setPendingChange({ user: customer, status: event.target.value as AccountStatus })}
                    style={{ minWidth: 150, padding: '8px 40px 8px 12px' }}
                  />
                ),
              },
              {
                key: 'details',
                header: '',
                render: (customer) => (
                  <button type="button" className="icon-btn" onClick={() => setOpenCustomerId(customer.id)}>
                    Details
                  </button>
                ),
              },
            ]}
          />
          {customers.data && <Pagination page={customers.data.page} totalPages={customers.data.totalPages} total={customers.data.total} onChange={setPage} />}
        </>
      )}
      <CustomerDetailsModal customerId={openCustomerId} onClose={() => setOpenCustomerId(null)} />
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
