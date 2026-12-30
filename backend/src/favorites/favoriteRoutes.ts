import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { requireActiveCustomer } from '../middleware/authorize.js'
import { getMyFavorites, putFavorite, removeFavorite } from './favoriteController.js'

export const favoriteRoutes = Router()

favoriteRoutes.use(authenticate, requireActiveCustomer)

favoriteRoutes.get('/', getMyFavorites)
favoriteRoutes.put('/:carId', putFavorite)
favoriteRoutes.delete('/:carId', removeFavorite)
