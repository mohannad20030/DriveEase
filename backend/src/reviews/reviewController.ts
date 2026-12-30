import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { validate } from '../middleware/validate.js'
import { getLoggedInUser } from '../utils/request.js'
import { createReview, deleteReview, listReviews } from './reviewService.js'
import { listReviewsQuerySchema, reviewIdParamsSchema, reviewInputSchema } from './reviewValidation.js'

// Sends the reviews of a car, one page at a time.
export async function getReviews(req: Request, res: Response) {
  const query = validate(listReviewsQuerySchema, req.query)
  return res.json(await listReviews(query))
}

// Checks the input and saves a review. Sends 201 (created).
export async function postReview(req: Request, res: Response) {
  const input = validate(reviewInputSchema, req.body)
  const user = getLoggedInUser(req)
  const id = await createReview(user.id, input)
  await logActivity(user.id, 'REVIEW_ADDED', 'reviews', id)
  return res.status(201).json({ id })
}

// Deletes a review and saves it in the activity logs. Sends 204 (done, nothing to send back).
export async function removeReview(req: Request, res: Response) {
  const { id } = validate(reviewIdParamsSchema, req.params)
  const user = getLoggedInUser(req)
  await deleteReview(user, id)
  await logActivity(user.id, 'REVIEW_DELETED', 'reviews', id)
  return res.status(204).end()
}
