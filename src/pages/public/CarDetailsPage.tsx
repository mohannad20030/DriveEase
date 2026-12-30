import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { checkAvailability, getCar, getCarSchedule } from '../../api/carApi'
import { errorMessage } from '../../api/client'
import CarGallery from '../../components/cars/CarGallery'
import CarSpecs from '../../components/cars/CarSpecs'
import FavoriteButton from '../../components/cars/FavoriteButton'
import Button from '../../components/common/Button'
import ErrorMessage from '../../components/common/ErrorMessage'
import Input from '../../components/common/Input'
import Loader from '../../components/common/Loader'
import { useAuth } from '../../hooks/useAuth'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { Availability } from '../../types/car'
import { calculateRentalPrice } from '../../utils/calculateRentalPrice'
import { addDays, fromDateTimeInput, toDateTimeInput } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'
import AvailabilityCalendar from '../../components/cars/AvailabilityCalendar'
import CarRating from '../../components/reviews/CarRating'
import CarReviews from '../../components/reviews/CarReviews'

// The first dates that we show: 3 days, starting tomorrow at 10:00.
function defaultDates() {
  const start = addDays(new Date(), 1)
  start.setHours(10, 0, 0, 0)
  return { start: toDateTimeInput(start), end: toDateTimeInput(addDays(start, 3)) }
}

// The page of one car, with its photos, price and calendar.
export default function CarDetailsPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const { addCar } = useBookingDraft()
  const toast = useToast()
  const car = useFetch(() => getCar(id), [id])
  const schedule = useFetch(() => getCarSchedule(id), [id])
  const [dates, setDates] = useState(defaultDates)
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [checking, setChecking] = useState(false)

  if (car.loading) return <Loader page />
  if (car.error || !car.data)
    return (
      <div className="details-page">
        <ErrorMessage title="Car not found" message={car.error ?? 'This car does not exist.'} onRetry={car.reload} />
      </div>
    )

  const c = car.data
  const price = calculateRentalPrice(c, dates.start, dates.end)
  const rentable = c.carStatus === 'Active' || c.carStatus === 'Under Maintenance'

  // Asks the backend if the car is free for these dates.
  const check = async () => {
    setChecking(true)
    try {
      setAvailability(await checkAvailability(c.id, fromDateTimeInput(dates.start), fromDateTimeInput(dates.end)))
    } catch (err) {
      setAvailability({ available: false, reason: errorMessage(err) })
    } finally {
      setChecking(false)
    }
  }

  // Adds the car to the booking, and can open the booking page.
  const add = (goToBooking: boolean) => {
    addCar(c, { startDate: dates.start, endDate: dates.end })
    toast.show(`${c.brand} ${c.model} added to your booking.`)
    if (goToBooking) navigate('/dashboard/booking/new')
  }

  return (
    <div className="details-page">
      <div className="details-container">
        <div className="details-left">
          <CarGallery car={c} />
          <div className="details-about">
            <p className="details-description" style={{ marginTop: 26 }}>
              {c.description}
            </p>
            <CarSpecs car={c} />
          </div>
        </div>

        <div>
          <div className="row-between details-top">
            <p className="details-brand">{c.brand}</p>
            <FavoriteButton car={c} />
          </div>
          <h1 className="details-title">
            {c.brand} {c.model}
          </h1>
          <CarRating car={c} />
          <div className="details-price">
            <span>
              {formatPrice(c.dailyPrice)} <small>/ day</small>
            </span>
            {c.weeklyPrice && (
              <small>
                {formatPrice(c.weeklyPrice)} / week
              </small>
            )}
            {c.monthlyPrice && (
              <small>
                {formatPrice(c.monthlyPrice)} / month
              </small>
            )}
          </div>
          <div className="details-divider" />

          {!isAdmin && (
            <section className="panel availability-box">
              <h2 className="panel-title">Check availability</h2>
              <div className="form-grid" style={{ marginTop: 18 }}>
                <Input
                  label="Pick-up"
                  type="datetime-local"
                  value={dates.start}
                  min={toDateTimeInput(new Date())}
                  onChange={(e) => {
                    setDates((d) => ({ ...d, start: e.target.value }))
                    setAvailability(null)
                  }}
                />
                <Input
                  label="Return"
                  type="datetime-local"
                  value={dates.end}
                  min={dates.start}
                  onChange={(e) => {
                    setDates((d) => ({ ...d, end: e.target.value }))
                    setAvailability(null)
                  }}
                />
              </div>
              <div className="row-between" style={{ marginTop: 16 }}>
                <span className="muted">
                  {price.days} day{price.days === 1 ? '' : 's'}
                </span>
                <strong className="car-price" style={{ margin: 0 }}>
                  {formatPrice(price.total)}
                </strong>
              </div>
              {availability && (
                <p className={`availability-result ${availability.available ? '' : 'unavailable'}`}>
                  {availability.available ? 'Good news: this car is free for these dates.' : availability.reason}
                </p>
              )}
              <div className="form-actions">
                <Button variant="secondary" onClick={check} loading={checking} disabled={!rentable || price.days === 0}>
                  Check dates
                </Button>
                <Button onClick={() => add(true)} disabled={!rentable || price.days === 0 || availability?.available === false}>
                  Book this car
                </Button>
                <Button variant="ghost" onClick={() => add(false)} disabled={!rentable || price.days === 0}>
                  + Add to booking
                </Button>
              </div>
              {!rentable && <p className="field-error">This car is currently not available for rent.</p>}

              {schedule.data && (
                <>
                  <p className="field-label" style={{ marginTop: 22 }}>
                    Car availability
                  </p>
                  <AvailabilityCalendar schedule={schedule.data} />
                </>
              )}
            </section>
          )}

          {isAdmin && (
            <Link to={`/admin/cars/${c.id}/edit`} className="btn btn-primary">
              Edit this car
            </Link>
          )}
          <div>
            <Link to="/cars" className="back-link">
              ← Back to cars
            </Link>
          </div>
        </div>
      </div>
      <CarReviews key={c.id} car={c} onDeleted={car.refresh} />
    </div>
  )
}
