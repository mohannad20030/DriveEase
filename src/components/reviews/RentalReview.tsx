import type { BookingItem } from '../../types/booking'
import Button from '../common/Button'
import Stars from './Stars'

interface RentalReviewProps {
  item: BookingItem
  onReview: () => void
  onDelete: () => void
}

// Shows the customer's review of a returned car, or the button to write one.
export default function RentalReview({ item, onReview, onDelete }: RentalReviewProps) {
  if (item.itemStatus !== 'Completed') return null

  if (!item.review) {
    return (
      <Button size="sm" onClick={onReview}>
        Rate this car
      </Button>
    )
  }

  return (
    <div className="rental-review">
      <span className="muted">Your review</span>
      <Stars rating={item.review.rating} />
      {item.review.comment && <p>{item.review.comment}</p>}
      <Button size="sm" variant="ghost" onClick={onDelete}>
        Delete review
      </Button>
    </div>
  )
}
