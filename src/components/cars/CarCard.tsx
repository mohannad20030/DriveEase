import { Link } from 'react-router-dom'
import { fileUrl } from '../../api/client'
import type { Car } from '../../types/car'
import { FALLBACK_CAR_IMAGE } from '../../utils/constants'
import { formatPrice } from '../../utils/formatPrice'
import { useBookingDraft } from '../../hooks/useBookingDraft'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import CarRating from '../reviews/CarRating'
import FavoriteButton from './FavoriteButton'

// Gets the main photo of a car, or a default photo if it has none.
export function primaryImage(car: Car): string {
  const mainImage = car.images.find((image) => image.isPrimary) ?? car.images[0]
  return fileUrl(mainImage?.imageUrl ?? null) ?? FALLBACK_CAR_IMAGE
}

// Shows one car in the list, with its photo and price.
export default function CarCard({ car }: { car: Car }) {
  const { addCar, hasCar } = useBookingDraft()
  const { isAdmin } = useAuth()
  const toast = useToast()
  const inBooking = hasCar(car.id)
  const unavailable = car.carStatus !== 'Active'

  return (
    <article className="car-card">
      <div className="car-image-wrap">
        {inBooking ? (
          <span className="car-badge in-booking">In your booking</span>
        ) : unavailable ? (
          <span className="car-badge muted">{car.carStatus}</span>
        ) : (
          car.categoryName && <span className="car-badge">{car.categoryName}</span>
        )}
        <img
          className="car-image"
          src={primaryImage(car)}
          alt={`${car.brand} ${car.model}`}
          loading="lazy"
          onError={(e) => (e.currentTarget.src = FALLBACK_CAR_IMAGE)}
        />
        <FavoriteButton car={car} />
      </div>
      <div className="car-info">
        <h3 className="car-name">
          {car.brand} {car.model}
        </h3>
        <CarRating car={car} />
        <p className="car-price">
          {formatPrice(car.dailyPrice)} <small>/ day</small>
        </p>
        <div className="car-details">
          <p>Year: {car.year}</p>
          <p>{car.transmission}</p>
          <p>{car.fuelType}</p>
          <p>{car.seats} seats</p>
        </div>
        <div className="car-buttons">
          <Link to={`/cars/${car.id}`} className="btn btn-primary">
            Details
          </Link>
          {!isAdmin && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={unavailable}
              onClick={() => {
                addCar(car)
                toast.show(`${car.brand} ${car.model} added to your booking.`)
              }}
            >
              {inBooking ? 'Add again' : 'Book'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
