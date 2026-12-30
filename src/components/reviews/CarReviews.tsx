import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { deleteReview, listReviews } from '../../api/reviewApi'
import { useAuth } from '../../hooks/useAuth'
import { useFetch } from '../../hooks/useFetch'
import { useToast } from '../../hooks/useToast'
import type { Car } from '../../types/car'
import type { Review } from '../../types/review'
import { formatDate } from '../../utils/formatDate'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import EmptyState from '../common/EmptyState'
import ErrorMessage from '../common/ErrorMessage'
import Loader from '../common/Loader'
import Pagination from '../common/Pagination'
import CarRating from './CarRating'
import Stars from './Stars'

interface CarReviewsProps {
  car: Car
  onDeleted: () => void
}

// The reviews of a car. An admin can also delete a bad review.
export default function CarReviews({ car, onDeleted }: CarReviewsProps) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [page, setPage] = useState(1)
  const reviews = useFetch(() => listReviews(car.id, page), [car.id, page])
  const [reviewToDelete, setReviewToDelete] = useState<Review | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Deletes the chosen review, then loads the first page again.
  const confirmDelete = async () => {
    if (!reviewToDelete) return
    setDeleting(true)
    try {
      await deleteReview(reviewToDelete.id)
      toast.show('Review deleted.')
      setReviewToDelete(null)
      setPage(1)
      reviews.reload()
      onDeleted()
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="panel car-reviews">
      <div className="row-between">
        <h2 className="panel-title">Reviews</h2>
        {car.averageRating !== null && <CarRating car={car} />}
      </div>

      {reviews.error ? (
        <ErrorMessage message={reviews.error} onRetry={reviews.reload} />
      ) : !reviews.data ? (
        <Loader />
      ) : reviews.data.total === 0 ? (
        <EmptyState icon="★" title="No reviews yet" message="Customers can review this car after they return it." />
      ) : (
        <ul className="review-list">
          {reviews.data.data.map((review) => (
            <li key={review.id}>
              <div className="row-between">
                <strong>{review.customerName}</strong>
                <span className="muted">{formatDate(review.createdAt)}</span>
              </div>
              <Stars rating={review.rating} />
              {review.comment && <p>{review.comment}</p>}
              {isAdmin && (
                <Button size="sm" variant="ghost" onClick={() => setReviewToDelete(review)}>
                  Delete review
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {reviews.data && <Pagination page={page} totalPages={reviews.data.totalPages} onChange={setPage} />}

      <ConfirmDialog
        open={reviewToDelete !== null}
        title="Delete this review?"
        message={`The review of ${reviewToDelete?.customerName ?? 'this customer'} will be removed for everyone.`}
        confirmText="Yes, delete"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setReviewToDelete(null)}
      />
    </section>
  )
}
