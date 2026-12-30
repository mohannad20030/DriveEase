import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cancelBooking, getBooking } from '../../api/bookingApi'
import { errorMessage } from '../../api/client'
import { deleteReview } from '../../api/reviewApi'
import BookingItemsList from '../../components/bookings/BookingItemsList'
import BookingStatusTimeline from '../../components/bookings/BookingStatusTimeline'
import PayBookingModal from '../../components/bookings/PayBookingModal'
import Button from '../../components/common/Button'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import StatusBadge from '../../components/common/StatusBadge'
import RentalReview from '../../components/reviews/RentalReview'
import ReviewModal from '../../components/reviews/ReviewModal'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import type { BookingItem } from '../../types/booking'
import { formatDateTime } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'

// Shows how much time is left before the booking expires.
function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [until])
  if (!until) return null
  const ms = new Date(until).getTime() - now
  if (ms <= 0) return 'expired'
  const h = Math.floor(ms / 3600_000)
  const m = Math.floor((ms % 3600_000) / 60_000)
  return `${h} h ${m} min`
}

// The page where the customer sees one booking, pays for it or cancels it.
export default function BookingDetailsPage() {
  const id = Number(useParams().id)
  const toast = useToast()
  const { user } = useAuth()
  const booking = useLiveFetch(() => getBooking(id), [id])
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [paying, setPaying] = useState(false)
  const [itemToReview, setItemToReview] = useState<BookingItem | null>(null)
  const [reviewIdToDelete, setReviewIdToDelete] = useState<number | null>(null)
  const [deletingReview, setDeletingReview] = useState(false)
  const countdown = useCountdown(booking.data?.bookingStatus === 'Pending' ? booking.data.holdExpiresAt : null)

  if (booking.loading && !booking.data) return <Loader />
  if (booking.error || !booking.data) return <ErrorMessage title="Booking not found" message={booking.error ?? ''} onRetry={booking.reload} />

  const b = booking.data
  const isMyBooking = b.userId === user?.id
  const canCancel = isMyBooking && b.bookingStatus === 'Pending'
  const canPay = isMyBooking && b.bookingStatus === 'Approved' && !b.isPaid && !b.hasPendingPayment

  // Cancels the booking.
  const cancel = async () => {
    setCancelling(true)
    try {
      booking.setData(await cancelBooking(b.id))
      toast.show('Booking cancelled.')
      setConfirmCancel(false)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setCancelling(false)
    }
  }

  // Deletes the customer's review, so they can write a new one.
  const confirmDeleteReview = async () => {
    if (reviewIdToDelete === null) return
    setDeletingReview(true)
    try {
      await deleteReview(reviewIdToDelete)
      toast.show('Review deleted.')
      setReviewIdToDelete(null)
      booking.refresh()
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setDeletingReview(false)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow={`Booking #${b.id}`}
        title={b.items.length === 1 ? b.items[0].carName : `${b.items.length} cars`}
        lead={`Requested ${formatDateTime(b.createdAt)}${b.companyName ? ` for ${b.companyName}` : ''}`}
        actions={
          <>
            {canPay && <Button onClick={() => setPaying(true)}>Pay now</Button>}
            {canCancel && (
              <Button variant="danger" onClick={() => setConfirmCancel(true)}>
                Cancel booking
              </Button>
            )}
          </>
        }
      />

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
        {countdown && countdown !== 'expired' && (
          <div className="alert" style={{ marginTop: 20, marginBottom: 0 }}>
            <span>
              <strong>Waiting for approval.</strong> Your cars are held for another {countdown}.
            </span>
          </div>
        )}
        {canPay && (
          <div className="alert alert-success" style={{ marginTop: 20, marginBottom: 0 }}>
            <span>
              <strong>Approved!</strong> Pay now to confirm your rental.
            </span>
            <Button size="sm" onClick={() => setPaying(true)}>
              Pay {formatPrice(b.totalAmount)}
            </Button>
          </div>
        )}
        {b.hasPendingPayment && (
          <div className="alert" style={{ marginTop: 20, marginBottom: 0 }}>
            <span>
              <strong>Payment waiting.</strong> We’ll confirm it when we receive your money.
            </span>
          </div>
        )}
        {b.adminNotes && (
          <div className={`alert ${b.bookingStatus === 'Rejected' ? 'alert-error' : ''}`} style={{ marginTop: 20, marginBottom: 0 }}>
            <span>
              <strong>Note from DriveEase:</strong> {b.adminNotes}
            </span>
          </div>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Cars</h2>
        <div style={{ marginTop: 20 }}>
          <BookingItemsList
            booking={b}
            renderActions={(item) =>
              isMyBooking && (
                <RentalReview
                  item={item}
                  onReview={() => setItemToReview(item)}
                  onDelete={() => setReviewIdToDelete(item.review?.id ?? null)}
                />
              )
            }
          />
        </div>
      </section>

      <div className="form-actions">
        <Link to="/dashboard/bookings" className="back-link" style={{ marginTop: 0 }}>
          ← All bookings
        </Link>
        {b.bookingStatus === 'Approved' && (
          <Link to="/dashboard/invoices" className="back-link" style={{ marginTop: 0 }}>
            Invoice
          </Link>
        )}
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this booking?"
        message="The cars will be released and other customers can book them. This can’t be undone."
        confirmText="Yes, cancel"
        danger
        loading={cancelling}
        onConfirm={cancel}
        onCancel={() => setConfirmCancel(false)}
      />
      <ConfirmDialog
        open={reviewIdToDelete !== null}
        title="Delete your review?"
        message="You can write a new review for this car after you delete this one."
        confirmText="Yes, delete"
        danger
        loading={deletingReview}
        onConfirm={confirmDeleteReview}
        onCancel={() => setReviewIdToDelete(null)}
      />
      <ReviewModal
        item={itemToReview}
        onClose={() => setItemToReview(null)}
        onSaved={() => {
          setItemToReview(null)
          toast.show('Thank you for your review!')
          booking.refresh()
        }}
      />
      <PayBookingModal
        booking={paying ? b : null}
        onClose={() => setPaying(false)}
        onPaid={() => {
          setPaying(false)
          toast.show('Payment recorded. Thank you!')
          booking.reload()
        }}
      />
    </>
  )
}
