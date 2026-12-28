import { useState, type FormEvent } from 'react'
import { listAllCars } from '../../api/carApi'
import { errorMessage } from '../../api/client'
import { createMaintenance, deleteMaintenance, listMaintenance, updateMaintenance } from '../../api/maintenanceApi'
import CarCalendarPanel from '../../components/cars/CarCalendarPanel'
import Button from '../../components/common/Button'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import Input from '../../components/common/Input'
import Modal from '../../components/common/Modal'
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
import type { Maintenance, MaintenanceStatus } from '../../types/maintenance'
import { MAINTENANCE_STATUSES, TABLE_PAGE_SIZE } from '../../utils/constants'
import { addDays, formatDateTime, fromDateTimeInput, toDateTimeInput } from '../../utils/formatDate'

// The empty form. The default is one day, starting tomorrow.
const emptyForm = () => ({
  carId: '',
  startDate: toDateTimeInput(addDays(new Date(), 1)),
  endDate: toDateTimeInput(addDays(new Date(), 2)),
  description: '',
  maintenanceStatus: 'Scheduled' as MaintenanceStatus,
})

// The page where the admin manages the maintenance of the cars.
export default function AdminMaintenancePage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<MaintenanceStatus | ''>('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  const records = useLiveFetch(() => listMaintenance({ search: debounced, status, page, limit: TABLE_PAGE_SIZE }), [debounced, status, page])
  const cars = useFetch(listAllCars)
  const [calendarVersion, setCalendarVersion] = useState(0)
  const [editing, setEditing] = useState<Maintenance | 'new' | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<Maintenance | null>(null)

  // Opens the form, empty for a new maintenance or filled for an old one.
  const open = (record: Maintenance | 'new') => {
    setEditing(record)
    setFormError('')
    setForm(
      record === 'new'
        ? emptyForm()
        : {
            carId: String(record.carId),
            startDate: toDateTimeInput(record.startDate),
            endDate: toDateTimeInput(record.endDate),
            description: record.description ?? '',
            maintenanceStatus: record.maintenanceStatus,
          },
    )
  }

  // Loads the list and the calendar again.
  const reloadPage = () => {
    records.reload()
    setCalendarVersion(calendarVersion + 1)
  }

  // Checks the form, then adds or updates the maintenance.
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!form.carId) return setFormError('Choose a car.')
    if (new Date(form.endDate) <= new Date(form.startDate)) return setFormError('The end must be after the start.')
    setSaving(true)
    try {
      const input = {
        carId: Number(form.carId),
        startDate: fromDateTimeInput(form.startDate),
        endDate: fromDateTimeInput(form.endDate),
        description: form.description.trim() || null,
        maintenanceStatus: form.maintenanceStatus,
      }
      if (editing === 'new') await createMaintenance(input)
      else if (editing) await updateMaintenance(editing.id, input)
      toast.show('Maintenance saved.')
      setEditing(null)
      reloadPage()
    } catch (error) {
      setFormError(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  // Deletes the chosen maintenance.
  const remove = async () => {
    if (!deleting) return
    setSaving(true)
    try {
      await deleteMaintenance(deleting.id)
      toast.show('Maintenance deleted.')
      reloadPage()
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
      setDeleting(null)
    }
  }

  const carOptions = (cars.data ?? []).map((car) => ({
    value: car.id,
    label: `${car.brand} ${car.model} · ${car.licensePlate}`,
  }))

  return (
    <>
      <PageTitle
        eyebrow="Fleet"
        title="Maintenance"
        lead="Scheduled and in-progress maintenance blocks the car from being booked."
        actions={<Button size="sm" onClick={() => open('new')}>+ Schedule</Button>}
      />
      <div className="toolbar">
        <SearchBar value={search} onChange={(text) => { setSearch(text); setPage(1) }} placeholder="Car or description…" />
        <Select aria-label="Status" placeholder="All statuses" value={status} options={MAINTENANCE_STATUSES} onChange={(event) => { setStatus(event.target.value as MaintenanceStatus | ''); setPage(1) }} />
      </div>
      {records.error ? (
        <ErrorMessage message={records.error} onRetry={records.reload} />
      ) : (
        <>
          <Table
            loading={records.loading}
            rows={records.data?.data ?? null}
            rowKey={(record) => record.id}
            emptyText="No maintenance records."
            columns={[
              { key: 'car', header: 'Car', render: (record) => <span className="strong">{record.carName}</span> },
              { key: 'from', header: 'From', render: (record) => formatDateTime(record.startDate) },
              { key: 'to', header: 'To', render: (record) => formatDateTime(record.endDate) },
              { key: 'desc', header: 'Work', render: (record) => record.description ?? '—' },
              { key: 'status', header: 'Status', render: (record) => <StatusBadge status={record.maintenanceStatus} /> },
              {
                key: 'actions',
                header: '',
                render: (record) => (
                  <div className="table-actions">
                    <button type="button" className="icon-btn" onClick={() => open(record)}>
                      Edit
                    </button>
                    <button type="button" className="icon-btn danger" onClick={() => setDeleting(record)}>
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
          />
          {records.data && <Pagination page={records.data.page} totalPages={records.data.totalPages} total={records.data.total} onChange={setPage} />}
        </>
      )}

      <CarCalendarPanel carOptions={carOptions} version={calendarVersion} />

      <Modal open={editing !== null} title={editing === 'new' ? 'Schedule maintenance' : 'Edit maintenance'} onClose={() => setEditing(null)}>
        <form onSubmit={save} className="stack" noValidate>
          <Select
            label="Car"
            required
            placeholder="Choose a car"
            value={form.carId}
            onChange={(event) => setForm({ ...form, carId: event.target.value })}
            options={carOptions}
            error={cars.error ?? undefined}
          />
          <div className="form-grid">
            <Input label="Start" type="datetime-local" required value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
            <Input label="End" type="datetime-local" required value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
          </div>
          <Select label="Status" value={form.maintenanceStatus} options={MAINTENANCE_STATUSES} onChange={(event) => setForm({ ...form, maintenanceStatus: event.target.value as MaintenanceStatus })} />
          <Input label="Work to do" multiline value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          {formError && <p className="field-error">{formError}</p>}
          <div className="form-actions" style={{ marginTop: 6 }}>
            <Button type="submit" loading={saving}>
              Save
            </Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete maintenance?"
        message={`The maintenance for ${deleting?.carName ?? ''} will be removed and the car becomes bookable for those dates.`}
        confirmText="Delete"
        danger
        loading={saving}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}
