import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createBooking } from '../../api/bookingApi'
import { checkAvailability } from '../../api/carApi'
import { errorMessage } from '../../api/client'
import { getEligibleDrivers } from '../../api/companyApi'
import BookingItemForm from '../../components/bookings/BookingItemForm'
import BookingSummary from '../../components/bookings/BookingSummary'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import PageTitle from '../../components/common/PageTitle'
import { useAuth } from '../../hooks/useAuth'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { Availability } from '../../types/car'
import type { DraftItem } from '../../types/booking'
import { rangesOverlap } from '../../utils/calculateRentalPrice'
import { fromDateTimeInput } from '../../utils/formatDate'

type ItemErrors = Record<string, Record<string, string>>

// Checks every car of the booking and returns the errors.
function validate(items: DraftItem[]): ItemErrors {
  const errors: ItemErrors = {}
  items.forEach((item, index) => {
    const e: Record<string, string> = {}
    const start = new Date(item.startDate)
    const end = new Date(item.endDate)
    if (!item.startDate || Number.isNaN(start.getTime())) e.startDate = 'Pick a start date.'
    else if (start.getTime() < Date.now() - 60_000) e.startDate = 'The start can’t be in the past.'
    if (!item.endDate || Number.isNaN(end.getTime())) e.endDate = 'Pick an end date.'
    else if (end <= start) e.endDate = 'Must be after the start.'
    if (item.pickupType === 'Delivery' && item.deliveryAddress.trim().length < 5) e.deliveryAddress = 'Enter the full delivery address.'
    if (!item.driverUserIds.length) e.drivers = 'Choose a driver.'
    const clash = items.some((other, j) => j !== index && other.carId === item.carId && rangesOverlap(other.startDate, other.endDate, item.startDate, item.endDate))
    if (clash) e.startDate = 'You added this car twice for overlapping dates.'
    if (Object.keys(e).length) errors[item.key] = e
  })
  return errors
}

// The page where the customer finishes and sends a booking.
export default function NewBookingPage() {
  const { user, isCompanyManager } = useAuth()
  const { items, updateItem, removeItem, clear } = useBookingDraft()
  const toast = useToast()
  const navigate = useNavigate()
  const drivers = useFetch(getEligibleDrivers)
  const [availability, setAvailability] = useState<Record<string, Availability | 'checking'>>({})
  const [showErrors, setShowErrors] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState('')

  // Individuals drive themselves: pre-select them as the driver.
  useEffect(() => {
    if (!user || isCompanyManager) return
    items.filter((i) => i.driverUserIds.length === 0).forEach((i) => updateItem(i.key, { driverUserIds: [user.id] }))
  }, [items, user, isCompanyManager, updateItem])

  useEffect(() => {
    const allowedDrivers = drivers.data
    if (!allowedDrivers) return

    items.forEach((item) => {
      const allowedIds = item.driverUserIds.filter((id) => allowedDrivers.some((driver) => driver.userId === id)).slice(0, 1)
      if (allowedIds.length < item.driverUserIds.length) updateItem(item.key, { driverUserIds: allowedIds })
    })
  }, [items, drivers.data, updateItem])

  // Re-check availability shortly after the dates of any car change.
  const datesKey = items.map((i) => `${i.key}|${i.carId}|${i.startDate}|${i.endDate}`).join(';')
  useEffect(() => {
    const timer = setTimeout(() => {
      items.forEach((item) => {
        const start = new Date(item.startDate)
        const end = new Date(item.endDate)
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return
        setAvailability((a) => ({ ...a, [item.key]: 'checking' }))
        checkAvailability(item.carId, fromDateTimeInput(item.startDate), fromDateTimeInput(item.endDate))
          .then((result) => setAvailability((a) => ({ ...a, [item.key]: result })))
          .catch((err) => setAvailability((a) => ({ ...a, [item.key]: { available: false, reason: errorMessage(err) } })))
      })
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datesKey])

  const errors = useMemo(() => validate(items), [items])
  const unavailable = items.some((i) => {
    const a = availability[i.key]
    return a && a !== 'checking' && !a.available
  })

  // Sends the booking if everything is correct, then opens its page.
  const submit = async () => {
    setShowErrors(true)
    setServerError('')
    if (Object.keys(errors).length || unavailable) {
      toast.show('Please fix the highlighted cars first.', 'error')
      return
    }
    setSubmitting(true)
    try {
      const booking = await createBooking({
        items: items.map((i) => ({
          carId: i.carId,
          startDate: fromDateTimeInput(i.startDate),
          endDate: fromDateTimeInput(i.endDate),
          pickupType: i.pickupType,
          deliveryAddress: i.pickupType === 'Delivery' ? i.deliveryAddress.trim() : undefined,
          driverUserIds: i.driverUserIds,
        })),
      })
      clear()
      toast.show(`Booking #${booking.id} sent for approval.`)
      navigate(`/dashboard/bookings/${booking.id}`)
    } catch (err) {
      setServerError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Rentals"
        title="New booking"
        lead="Book one car or several. Every car can have its own dates and pickup choice."
        actions={
          <Link to="/cars" className="btn btn-secondary btn-sm">
            + Add a car
          </Link>
        }
      />

      {!user?.isVerified && (
        <div className="alert alert-warning">
          <span>
            <strong>Verification required.</strong> You can prepare your booking now, but you can only submit it once your documents are approved.
          </span>
          <Link to={isCompanyManager ? '/dashboard/company' : '/dashboard/documents'} className="btn btn-primary btn-sm">
            Documents
          </Link>
        </div>
      )}
      {serverError && (
        <div className="alert alert-error" role="alert">
          {serverError}
        </div>
      )}

      {drivers.error && <ErrorMessage message={drivers.error} onRetry={drivers.reload} />}

      {items.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon="🚗"
            title="Your booking is empty"
            message="Browse our cars and press “Book” on the ones you want."
            action={
              <Link to="/cars" className="btn btn-primary">
                Browse cars
              </Link>
            }
          />
        </section>
      ) : (
        <div className="booking-layout">
          <div>
            {items.map((item, index) => (
              <BookingItemForm
                key={item.key}
                item={item}
                index={index}
                drivers={drivers.data ?? []}
                ownerId={user?.id}
                selfDriverName={isCompanyManager ? undefined : user?.fullName}
                availability={availability[item.key]}
                errors={showErrors ? errors[item.key] ?? {} : {}}
                onChange={(changes) => updateItem(item.key, changes)}
                onRemove={() => removeItem(item.key)}
              />
            ))}
            {isCompanyManager && (
              <p className="muted" style={{ marginTop: 14 }}>
                Each car has one driver: you or another person. Another driver needs a normal account and has to accept your invitation. Invite drivers in{' '}
                <Link to="/dashboard/company/members" className="text-red">
                  Members & drivers
                </Link>
                .
              </p>
            )}
          </div>
          <BookingSummary
            items={items}
            submitting={submitting}
            disabled={!user?.isVerified || unavailable}
            onSubmit={submit}
            notice={unavailable ? <p className="field-error" style={{ marginTop: 12 }}>One of your cars isn’t free on the chosen dates.</p> : undefined}
          />
        </div>
      )}
    </>
  )
}
