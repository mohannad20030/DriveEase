import { useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteCar, listCars } from '../../api/carApi'
import { listCategories } from '../../api/categoryApi'
import { errorMessage } from '../../api/client'
import { primaryImage } from '../../components/cars/CarCard'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { Car, CarStatus } from '../../types/car'
import { CAR_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'

// The page with all the cars, for the admin.
export default function AdminCarsPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState<CarStatus | 'All'>('All')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const categories = useFetch(listCategories)
  const cars = useLiveFetch(
    () => listCars({ search: debounced, categoryId: categoryId ? Number(categoryId) : undefined, status, page, limit: TABLE_PAGE_SIZE, sort: 'name' }),
    [debounced, categoryId, status, page],
  )
  const [deleting, setDeleting] = useState<Car | null>(null)
  const [busy, setBusy] = useState(false)

  // Deletes the chosen car.
  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await deleteCar(deleting.id)
      toast.show('Car deleted.')
      cars.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Fleet"
        title="Cars"
        lead="Add cars, update prices and specs, or take a car out of service."
        actions={
          <Link to="/admin/cars/new" className="btn btn-primary btn-sm">
            + Add car
          </Link>
        }
      />
      <div className="toolbar">
        <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Brand, model or plate…" />
        <Select
          aria-label="Category"
          placeholder="All categories"
          value={categoryId}
          options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
          onChange={(e) => { setCategoryId(e.target.value); setPage(1) }}
        />
        <Select
          aria-label="Status"
          value={status}
          options={[{ value: 'All', label: 'All statuses' }, ...CAR_STATUSES.map((s) => ({ value: s, label: s }))]}
          onChange={(e) => { setStatus(e.target.value as CarStatus | 'All'); setPage(1) }}
        />
      </div>
      {cars.error ? (
        <ErrorMessage message={cars.error} onRetry={cars.reload} />
      ) : (
        <>
          <Table
            loading={cars.loading}
            rows={cars.data?.data ?? null}
            rowKey={(c) => c.id}
            emptyText="No cars found."
            columns={[
              { key: 'img', header: '', render: (c) => <img className="thumb" src={primaryImage(c)} alt="" /> },
              { key: 'car', header: 'Car', render: (c) => <><span className="strong">{c.brand} {c.model}</span><span className="cell-sub">{c.year} · {c.categoryName ?? 'No category'}</span></> },
              { key: 'plate', header: 'Plate', render: (c) => <code>{c.licensePlate}</code> },
              { key: 'price', header: 'Daily', render: (c) => <span className="strong">{formatPrice(c.dailyPrice)}</span> },
              { key: 'specs', header: 'Specs', render: (c) => `${c.transmission} · ${c.fuelType} · ${c.seats} seats` },
              { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.carStatus} /> },
              {
                key: 'actions',
                header: '',
                render: (c) => (
                  <div className="table-actions">
                    <Link to={`/cars/${c.id}`} className="icon-btn">
                      View
                    </Link>
                    <Link to={`/admin/cars/${c.id}/edit`} className="icon-btn">
                      Edit
                    </Link>
                    <button type="button" className="icon-btn danger" onClick={() => setDeleting(c)}>
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
          />
          {cars.data && <Pagination page={cars.data.page} totalPages={cars.data.totalPages} total={cars.data.total} onChange={setPage} />}
        </>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete car?"
        message={`${deleting?.brand ?? ''} ${deleting?.model ?? ''} will be removed with its photos. Cars with bookings can’t be deleted; retire them instead.`}
        confirmText="Delete"
        danger
        loading={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}
