import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { requireActiveCustomer } from '../middleware/authorize.js'
import { getReviews, postReview, removeReview } from './reviewController.js'

export const reviewRoutes = Router()

reviewRoutes.get('/', getReviews)
reviewRoutes.post('/', authenticate, requireActiveCustomer, postReview)
reviewRoutes.delete('/:id', authenticate, removeReview)
