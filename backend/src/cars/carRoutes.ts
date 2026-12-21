import { Router } from 'express'
import { requireAdmin } from '../middleware/temporaryAdminGuard.js'
import { imageUpload } from '../middleware/upload.js'
import { getCar, getCarAvailability, listCars, postCar, putCar, removeCar, uploadCarImage } from './carController.js'

export const carRoutes = Router()

carRoutes.get('/', listCars)
carRoutes.get('/:id/availability', getCarAvailability)
carRoutes.get('/:id', getCar)
carRoutes.post('/', requireAdmin, postCar)
carRoutes.post('/images', requireAdmin, imageUpload('cars'), uploadCarImage)
carRoutes.put('/:id', requireAdmin, putCar)
carRoutes.delete('/:id', requireAdmin, removeCar)
