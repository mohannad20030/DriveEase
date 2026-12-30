import { HttpError } from '../errors/httpError.js'
import type { AuthUser } from '../types/auth.js'
import { isUniqueViolation } from '../utils/databaseErrors.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { deleteReviewById, findRentedCar, findReviewOwner, findReviewsOfCar, insertReview, type Review } from './reviewRepository.js'
import type { ListReviewsQuery, ReviewInput } from './reviewValidation.js'

// Gets one page of the reviews of a car.
export async function listReviews(query: ListReviewsQuery): Promise<Paginated<Review>> {
  const { carId, page, limit } = query
  const { rows, total } = await findReviewsOfCar(carId, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Saves a review. Only the customer who booked the car can write it, after the car is returned, and only
// once.
export async function createReview(userId: number, review: ReviewInput): Promise<number> {
  const rentedCar = await findRentedCar(review.bookingItemId)

  if (!rentedCar || rentedCar.userId !== userId) {
    throw new HttpError(404, 'This rental was not found.')
  }
  if (rentedCar.itemStatus !== 'Completed') {
    throw new HttpError(409, 'You can review the car after you return it.')
  }

  try {
    return await insertReview(review)
  } catch (error) {
    if (isUniqueViolation(error, 'uq_reviews_booking_item_id')) {
      throw new HttpError(409, 'You already reviewed this rental.')
    }
    throw error
  }
}

// Deletes a review. Customers can delete only their own review, and an admin can delete any review.
export async function deleteReview(user: AuthUser, reviewId: number): Promise<void> {
  const ownerId = await findReviewOwner(reviewId)
  const canDelete = user.role === 'Admin' || ownerId === user.id

  if (ownerId === null || !canDelete) {
    throw new HttpError(404, 'This review was not found.')
  }
  await deleteReviewById(reviewId)
}
