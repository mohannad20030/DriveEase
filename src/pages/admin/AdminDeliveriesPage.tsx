import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listDeliveries, updateDelivery } from '../../api/bookingApi'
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
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { DeliveryRow, DeliveryStatus, PickupType } from '../../types/booking'
import { DELIVERY_STATUSES, STATUSES_BY_PICKUP_TYPE, TABLE_PAGE_SIZE } from '../../utils/constants'
import { formatDateTime, fromDateTimeInput, toDateTimeInput } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

export default function AdminDeliveriesPage() {
  const toast = useToast()
  const [status, setStatus] = useState<DeliveryStatus | ''>('')
  const [pickupType, setPickupType] = useState<PickupType | ''>('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const rows = useFetch(() => listDeliveries({ status, pickupType, date, page, limit: TABLE_PAGE_SIZE }), [status, pickupType, date, page])
  const [editing, setEditing] = useState<DeliveryRow | null>(null)
  const [form, setForm] = useState({ deliveryStatus: 'Pending' as DeliveryStatus, scheduledTime: '', deliveryFee: '0' })
  const [saving, setSaving] = useState(false)

  const open = (row: DeliveryRow) => {
    setEditing(row)
    setForm({ deliveryStatus: row.deliveryStatus, scheduledTime: row.scheduledTime ? toDateTimeInput(row.scheduledTime) : toDateTimeInput(row.startDate), deliveryFee: String(row.deliveryFee) })
  }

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
      <PageTitle eyebrow="Rentals" title="Pickup & delivery" lead="Schedule drivers for deliveries and track office pickups and returns." />
      <div className="toolbar">
        <Select aria-label="Type" placeholder="Pickup & delivery" value={pickupType} options={['Office', 'Delivery']} onChange={(e) => { setPickupType(e.target.value as PickupType | ''); setPage(1) }} />
        <Select aria-label="Status" placeholder="All statuses" value={status} options={DELIVERY_STATUSES} onChange={(e) => { setStatus(e.target.value as DeliveryStatus | ''); setPage(1) }} />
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
              { key: 'when', header: 'Rental starts', render: (r) => formatDateTime(r.startDate) },
              { key: 'booking', header: 'Booking', render: (r) => <Link className="text-red" to={`/admin/bookings/${r.bookingId}`}>#{r.bookingId}</Link> },
              { key: 'car', header: 'Car', render: (r) => <span className="strong">{r.carName}</span> },
              { key: 'customer', header: 'Customer', render: (r) => r.customerName },
              { key: 'type', header: 'Type', render: (r) => <>{r.pickupType}{r.deliveryFee > 0 && <span className="cell-sub">{formatPrice(r.deliveryFee)}</span>}</> },
              { key: 'where', header: 'Address', render: (r) => r.deliveryAddress ?? r.pickupAddress ?? '—' },
              { key: 'scheduled', header: 'Scheduled', render: (r) => formatDateTime(r.scheduledTime) },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.deliveryStatus} /> },
              {
                key: 'edit',
                header: '',
                render: (r) => (
                  <button type="button" className="icon-btn" onClick={() => open(r)}>
                    Update
                  </button>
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
