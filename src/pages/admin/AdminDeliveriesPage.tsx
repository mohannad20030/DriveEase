import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listDeliveries, updateDelivery, updateItemStatus } from '../../api/bookingApi'
import { errorMessage } from '../../api/client'
import Button from '../../components/common/Button'
import ErrorMessage from '../../components/common/ErrorMessage'
import Input from '../../components/common/Input'
import Modal from '../../components/common/Modal'
import PageTitle from '../../components/common/PageTitle'
import Pagination from '../../components/common/Pagination'
import Select from '../../components/common/Select'
import StatusBadge from '../../components/common/StatusBadge'
import Table from '../../components/common/Table'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { DeliveryRow, DeliveryStatus, PickupType } from '../../types/booking'
import { STATUSES_BY_PICKUP_TYPE, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDateTime, fromDateTimeInput, toDateTimeInput } from '../../utils/formatDate'

// The page with all the pickups and deliveries.
export default function AdminDeliveriesPage() {
  const toast = useToast()
  const [pickupType, setPickupType] = useState<PickupType | ''>('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const rows = useLiveFetch(() => listDeliveries({ pickupType, date, page, limit: TABLE_PAGE_SIZE }), [pickupType, date, page])
  const [editing, setEditing] = useState<DeliveryRow | null>(null)
  const [form, setForm] = useState({ deliveryStatus: 'Pending' as DeliveryStatus, scheduledTime: '', deliveryFee: '0' })
  const [saving, setSaving] = useState(false)

  const [busyId, setBusyId] = useState<number | null>(null)

  // Marks a car as handed over or returned.
  const moveCar = async (row: DeliveryRow, itemStatus: 'Active' | 'Completed') => {
    setBusyId(row.id)
    try {
      await updateItemStatus(row.bookingItemId, itemStatus)
      toast.show(itemStatus === 'Active' ? 'Car handed over.' : 'Car is back.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  // Opens the form with the values of this delivery.
  const open = (row: DeliveryRow) => {
    setEditing(row)
    setForm({ deliveryStatus: row.deliveryStatus, scheduledTime: row.scheduledTime ? toDateTimeInput(row.scheduledTime) : toDateTimeInput(row.startDate), deliveryFee: String(row.deliveryFee) })
  }

  // Saves the new status, time and fee.
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      await updateDelivery(editing.id, { deliveryStatus: form.deliveryStatus, scheduledTime: form.scheduledTime ? fromDateTimeInput(form.scheduledTime) : null, deliveryFee: Number(form.deliveryFee) })
      toast.show('Pickup/delivery updated.')
      setEditing(null)
      rows.reload()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="Rentals" title="Pickup & delivery" lead="Plan when each car leaves, hand it over after the payment, and mark it when it is back." />
      <div className="toolbar">
        <Select aria-label="Type" placeholder="Pickup & delivery" value={pickupType} options={['Office', 'Delivery']} onChange={(e) => { setPickupType(e.target.value as PickupType | ''); setPage(1) }} />
        <input type="date" aria-label="Date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} />
      </div>
      {rows.error ? (
        <ErrorMessage message={rows.error} onRetry={rows.reload} />
      ) : (
        <>
          <Table
            loading={rows.loading}
            rows={rows.data?.data ?? null}
            rowKey={(r) => r.id}
            emptyText="Nothing scheduled."
            columns={[
              {
                key: 'when',
                header: 'When',
                render: (r) => (
                  <>
                    <span className="strong">{formatDateTime(r.scheduledTime ?? r.startDate)}</span>
                    <span className="cell-sub">back on {formatDateTime(r.endDate)}</span>
                  </>
                ),
              },
              {
                key: 'car',
                header: 'Car',
                render: (r) => (
                  <>
                    <span className="strong">{r.carName}</span>
                    <span className="cell-sub">
                      {r.customerName} · <Link className="text-red" to={`/admin/bookings/${r.bookingId}`}>booking #{r.bookingId}</Link>
                    </span>
                  </>
                ),
              },
              {
                key: 'where',
                header: 'Where',
                render: (r) => (
                  <>
                    {r.pickupType === 'Office' ? 'Office pickup' : 'Delivery'}
                    <span className="cell-sub">{r.deliveryAddress ?? r.pickupAddress}</span>
                  </>
                ),
              },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.itemStatus === 'Completed' ? 'Returned' : r.deliveryStatus} /> },
              {
                key: 'actions',
                header: '',
                render: (r) => (
                  <div className="table-actions">
                    {r.itemStatus === 'Approved' && (
                      <button type="button" className="icon-btn" onClick={() => open(r)}>
                        Schedule
                      </button>
                    )}
                    {r.itemStatus === 'Approved' && !r.isPaid && <span className="muted">Not paid yet</span>}
                    {r.itemStatus === 'Approved' && r.isPaid && (
                      <button type="button" className="icon-btn success" disabled={busyId === r.id} onClick={() => moveCar(r, 'Active')}>
                        Hand over
                      </button>
                    )}
                    {r.itemStatus === 'Active' && (
                      <button type="button" className="icon-btn success" disabled={busyId === r.id} onClick={() => moveCar(r, 'Completed')}>
                        Car is back
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          {rows.data && <Pagination page={rows.data.page} totalPages={rows.data.totalPages} total={rows.data.total} onChange={setPage} />}
        </>
      )}
      <Modal open={Boolean(editing)} title={`${editing?.pickupType === 'Delivery' ? 'Delivery' : 'Pickup'} · ${editing?.carName ?? ''}`} onClose={() => setEditing(null)}>
        <form onSubmit={save} className="stack">
          <p className="muted">{editing?.deliveryAddress ?? editing?.pickupAddress}</p>
          <Select label="Status" value={form.deliveryStatus} options={STATUSES_BY_PICKUP_TYPE[editing?.pickupType ?? 'Office']} onChange={(e) => setForm({ ...form, deliveryStatus: e.target.value as DeliveryStatus })} />
          <Input label="Scheduled time" type="datetime-local" value={form.scheduledTime} onChange={(e) => setForm({ ...form, scheduledTime: e.target.value })} />
          {editing?.pickupType === 'Delivery' && (
            <Input label="Delivery fee" type="number" min="0" step="0.01" required value={form.deliveryFee} onChange={(e) => setForm({ ...form, deliveryFee: e.target.value })} />
          )}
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
    </>
  )
}
