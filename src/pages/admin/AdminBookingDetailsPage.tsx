import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getBooking, reviewBooking, updateItemStatus } from '../../api/bookingApi'
import { errorMessage } from '../../api/client'
import BookingItemsList from '../../components/bookings/BookingItemsList'
import BookingStatusTimeline from '../../components/bookings/BookingStatusTimeline'
import Button from '../../components/common/Button'
import ErrorMessage from '../../components/common/ErrorMessage'
import Input from '../../components/common/Input'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

export default function AdminBookingDetailsPage() {
  const id = Number(useParams().id)
  const toast = useToast()
  const booking = useFetch(() => getBooking(id), [id])
  const [notes, setNotes] = useState('')
  const [notesError, setNotesError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  if (booking.loading && !booking.data) return <Loader />
  if (booking.error || !booking.data) return <ErrorMessage message={booking.error ?? ''} onRetry={booking.reload} />
  const b = booking.data

  const decide = async (decision: 'Approved' | 'Rejected') => {
    if (decision === 'Rejected' && !notes.trim()) {
      setNotesError('Tell the customer why you’re rejecting this booking.')
      return
    }
    setBusy(decision)
    try {
      booking.setData(await reviewBooking(b.id, { decision, notes: notes.trim() || undefined }))
      toast.show(`Booking ${decision.toLowerCase()}. The customer was notified.`)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(null)
    }
  }

  const moveItem = async (itemId: number, status: 'Active' | 'Completed') => {
    setBusy(`item-${itemId}`)
    try {
      booking.setData(await updateItemStatus(itemId, status))
      toast.show(status === 'Active' ? 'Car marked as handed over.' : 'Car marked as returned.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageTitle eyebrow={`Booking #${b.id}`} title={b.companyName ?? b.customerName} lead={`${b.customerEmail} · requested ${formatDateTime(b.createdAt)}`} />

      <div className="grid-2">
        <section className="panel">
          <div className="row-between" style={{ marginBottom: 18 }}>
            <div className="row">
              <StatusBadge status={b.bookingStatus} />
              {b.isPaid && <StatusBadge status="Paid" />}
            </div>
            <strong className="car-price" style={{ margin: 0 }}>
              {formatPrice(b.totalAmount)}
            </strong>
          </div>
          <BookingStatusTimeline booking={b} />
          <div style={{ marginTop: 20 }}>
            <div className="summary-row">
              <span>Customer</span>
              <strong>{b.customerName}</strong>
            </div>
            <div className="summary-row">
              <span>Company</span>
              <strong>{b.companyName ?? '—'}</strong>
            </div>
            <div className="summary-row">
              <span>Hold expires</span>
              <strong>{formatDateTime(b.holdExpiresAt)}</strong>
            </div>
            <div className="summary-row">
              <span>Reviewed</span>
              <strong>{formatDateTime(b.reviewedAt)}</strong>
            </div>
            {b.adminNotes && (
              <div className="summary-row">
                <span>Notes</span>
                <strong>{b.adminNotes}</strong>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Decision</h2>
          {b.bookingStatus === 'Pending' ? (
            <div className="stack" style={{ marginTop: 18 }}>
              <p className="muted">Approving re-checks every car for overlapping bookings and maintenance, then creates the invoice.</p>
              <Input
                label="Notes for the customer"
                multiline
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value)
                  setNotesError('')
                }}
                placeholder="Required when rejecting"
                error={notesError}
              />
              <div className="form-actions" style={{ marginTop: 0 }}>
                <Button variant="success" onClick={() => decide('Approved')} loading={busy === 'Approved'} disabled={Boolean(busy)}>
                  Approve
                </Button>
                <Button variant="danger" onClick={() => decide('Rejected')} loading={busy === 'Rejected'} disabled={Boolean(busy)}>
                  Reject
                </Button>
              </div>
            </div>
          ) : (
            <p className="muted" style={{ marginTop: 18 }}>
              This booking is {b.bookingStatus.toLowerCase()}. {b.bookingStatus === 'Approved' && 'Use the buttons on each car when it leaves and comes back.'}
            </p>
          )}
        </section>
      </div>

      <section className="panel">
        <h2 className="panel-title">Cars</h2>
        <div style={{ marginTop: 20 }}>
          <BookingItemsList
            booking={b}
            renderActions={(item) => (
              <>
                {item.itemStatus === 'Approved' && (
                  <button type="button" className="icon-btn" disabled={busy === `item-${item.id}`} onClick={() => moveItem(item.id, 'Active')}>
                    Handed over
                  </button>
                )}
                {item.itemStatus === 'Active' && (
                  <button type="button" className="icon-btn success" disabled={busy === `item-${item.id}`} onClick={() => moveItem(item.id, 'Completed')}>
                    Returned
                  </button>
                )}
              </>
            )}
          />
        </div>
      </section>
      <Link to="/admin/bookings" className="back-link">
        ← All bookings
      </Link>
    </>
  )
}
