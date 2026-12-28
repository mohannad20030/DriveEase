import { useState } from 'react'
import { LOG_ENTITIES, listActivityLogs } from '../../api/activityLogApi'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import Table from '../../components/common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { formatDateTime } from '../../utils/formatDate'

// Makes an action easy to read, for example CAR_ADDED becomes "Car added".
function formatAction(action: string): string {
  const words = action.replaceAll('_', ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// The page where the admin sees who did what.
export default function AdminActivityLogsPage() {
  const [search, setSearch] = useState('')
  const [entity, setEntity] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const logs = useLiveFetch(() => listActivityLogs({ search: debounced, entity, date, page, limit: 15 }), [debounced, entity, date, page])

  return (
    <>
      <PageTitle eyebrow="System" title="Activity logs" lead="Who did what, and when." />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Person or action…" />
        <Select aria-label="Area" placeholder="All areas" value={entity} options={LOG_ENTITIES} onChange={(e) => { setEntity(e.target.value); setPage(1) }} />
        <input type="date" aria-label="Date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} />
      </div>
      {logs.error ? (
        <ErrorMessage message={logs.error} onRetry={logs.reload} />
      ) : (
        <>
          <Table
            loading={logs.loading}
            rows={logs.data?.data ?? null}
            rowKey={(l) => l.id}
            emptyText="No activity found."
            columns={[
              { key: 'when', header: 'When', render: (l) => formatDateTime(l.createdAt) },
              { key: 'who', header: 'Who', render: (l) => <span className="strong">{l.userName ?? 'System'}</span> },
              { key: 'action', header: 'Action', render: (l) => formatAction(l.action) },
              { key: 'entity', header: 'Area', render: (l) => <code>{l.entity ?? '—'}</code> },
              { key: 'id', header: 'Record', render: (l) => (l.entityId ? `#${l.entityId}` : '—') },
            ]}
          />
          {logs.data && <Pagination page={logs.data.page} totalPages={logs.data.totalPages} total={logs.data.total} onChange={setPage} />}
        </>
      )}
    </>
  )
}
