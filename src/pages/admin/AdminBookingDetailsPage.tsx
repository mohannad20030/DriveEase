import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getBooking, reviewBooking, updateItemStatus } from '../../api/bookingApi'
import { errorMessage } from '../../api/client'
import { updatePaymentStatus } from '../../api/paymentApi'
import BookingItemsList from '../../components/bookings/BookingItemsList'
import CancelBookingDialog from '../../components/bookings/CancelBookingDialog'
import BookingStatusTimeline from '../../components/bookings/BookingStatusTimeline'
import Button from '../../components/common/Button'
import ErrorMessage from '../../components/common/ErrorMessage'
import Input from '../../components/common/Input'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import TypeConfirmDialog from '../../components/common/TypeConfirmDialog'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import { getNextStep } from '../../utils/bookingSteps'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

interface ActionToConfirm {
  title: string
  message: string
  run: () => Promise<void>
}

// The page where the admin sees and reviews one booking.
export default function AdminBookingDetailsPage() {
  const id = Number(useParams().id)
  const toast = useToast()
  const booking = useLiveFetch(() => getBooking(id), [id])
  const [notes, setNotes] = useState('')
  const [notesError, setNotesError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [actionToConfirm, setActionToConfirm] = useState<ActionToConfirm | null>(null)

  if (booking.loading && !booking.data) return <Loader />
  if (booking.error || !booking.data) return <ErrorMessage message={booking.error ?? ''} onRetry={booking.reload} />
  const b = booking.data

  // Approves or rejects the booking. A rejection needs a note.
  const decide = async (decision: 'Approved' | 'Rejected') => {
    if (decision === 'Rejected' && !notes.trim()) {
      setNotesError('Tell the customer why you’re rejecting this booking.')
      return
    }
    setBusy(decision)
    try {
      booking.setData(await reviewBooking(b.id, { decision, notes: notes.trim() || undefined }))
      toast.show(`Booking ${decision.toLowerCase()}.`)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(null)
    }
  }

  // Marks the waiting payment as paid.
  const confirmPayment = async () => {
    if (!b.pendingPayment) return
    setBusy('payment')
    try {
      await updatePaymentStatus(b.pendingPayment.id, 'Paid')
      toast.show('Payment confirmed. You can hand over the car.')
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(null)
    }
  }

  // Marks a car as handed over or returned.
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

  // Runs the action after the admin typed "confirm", then closes the window.
  const runAction = async () => {
    await actionToConfirm?.run()
    setActionToConfirm(null)
  }

  return (
    <>
      <PageTitle eyebrow={`Booking #${b.id}`} title={b.companyName ?? b.customerName} lead={`${b.customerEmail ?? 'Deleted account'} · requested ${formatDateTime(b.createdAt)}`} />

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
            {b.companyName && (
              <div className="summary-row">
                <span>Company</span>
                <strong>{b.companyName}</strong>
              </div>
            )}
            {b.bookingStatus === 'Pending' && (
              <div className="summary-row">
                <span>Hold expires</span>
                <strong>{formatDateTime(b.holdExpiresAt)}</strong>
              </div>
            )}
            {b.adminNotes && (
              <div className="summary-row">
                <span>Notes</span>
                <strong>{b.adminNotes}</strong>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Next step</h2>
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
          ) : b.bookingStatus === 'Approved' && !b.isPaid ? (
            <div className="stack" style={{ marginTop: 18 }}>
              {b.pendingPayment ? (
                <>
                  <p className="muted">
                    The customer chose “{b.pendingPayment.paymentMethod}”. Mark it as paid when you receive {formatPrice(b.totalAmount)}.
                    Then you can hand over the car.
                  </p>
                  <div>
                    <Button
                      size="lg"
                      onClick={() =>
                        setActionToConfirm({
                          title: 'Mark as paid?',
                          message: `Only continue if you received ${formatPrice(b.totalAmount)}.`,
                          run: confirmPayment,
                        })
                      }
                    >
                      Mark as paid
                    </Button>
                  </div>
                </>
              ) : (
                <p className="muted">Waiting for the customer to pay. You can hand over the car after the payment.</p>
              )}
              <div>
                <Button variant="danger" onClick={() => setIsCancelling(true)}>
                  Cancel booking
                </Button>
              </div>
            </div>
          ) : b.bookingStatus === 'Approved' ? (
            <p className="muted" style={{ marginTop: 18 }}>
              {getNextStep(b)}. Use the button on each car below.
            </p>
          ) : (
            <p className="muted" style={{ marginTop: 18 }}>
              This booking is {b.bookingStatus.toLowerCase()}. There is nothing left to do.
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
                {item.itemStatus === 'Approved' && b.isPaid && (
                  <Button
                    size="lg"
                    onClick={() =>
                      setActionToConfirm({
                        title: 'Hand over the car?',
                        message: `${b.customerName} receives the ${item.carName} now.`,
                        run: () => moveItem(item.id, 'Active'),
                      })
                    }
                  >
                    Hand over the car
                  </Button>
                )}
                {item.itemStatus === 'Active' && (
                  <Button
                    size="lg"
                    onClick={() =>
                      setActionToConfirm({
                        title: 'Is the car back?',
                        message: `Only continue if the ${item.carName} is back at the office. The booking is completed when all its cars are back.`,
                        run: () => moveItem(item.id, 'Completed'),
                      })
                    }
                  >
                    Car is back
                  </Button>
                )}
              </>
            )}
          />
        </div>
      </section>
      <Link to="/admin/bookings" className="back-link">
        ← All bookings
      </Link>
      {isCancelling && <CancelBookingDialog booking={b} onCancelled={booking.setData} onClose={() => setIsCancelling(false)} />}
      {actionToConfirm && (
        <TypeConfirmDialog
          title={actionToConfirm.title}
          message={actionToConfirm.message}
          loading={busy !== null}
          onConfirm={runAction}
          onCancel={() => setActionToConfirm(null)}
        />
      )}
    </>
  )
}
