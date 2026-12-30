import type { Paginated } from '../types/api'
import type { Review, ReviewInput } from '../types/review'
import { apiRequest } from './client'

// Gets one page of the reviews of a car.
export function listReviews(carId: number, page: number): Promise<Paginated<Review>> {
  return apiRequest('/reviews', { query: { carId, page } })
}

// Sends a review for a car that the customer returned.
export function createReview(review: ReviewInput): Promise<{ id: number }> {
  return apiRequest('/reviews', { method: 'POST', body: review })
}

// Deletes a review.
export function deleteReview(id: number): Promise<void> {
  return apiRequest(`/reviews/${id}`, { method: 'DELETE' })
}
