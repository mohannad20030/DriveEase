import type { Car } from '../../types/car'
import Stars from './Stars'

// Shows the average rating of a car and how many reviews it has.
export default function CarRating({ car }: { car: Car }) {
  if (car.averageRating === null) return <p className="car-rating muted">No reviews yet</p>

  return (
    <p className="car-rating">
      <Stars rating={car.averageRating} />
      <strong>{car.averageRating.toFixed(1)}</strong>
      <span className="muted">
        ({car.reviewCount} {car.reviewCount === 1 ? 'review' : 'reviews'})
      </span>
    </p>
  )
}
