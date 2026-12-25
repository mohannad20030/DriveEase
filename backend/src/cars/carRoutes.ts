import { Router } from 'express'
import { authenticate, optionalAuthenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { carPhotoUpload } from '../middleware/upload.js'
import {
  getCar,
  getCarAvailability,
  getCarSchedule,
  listCars,
  postCar,
  putCar,
  removeCar,
  sendCarPhoto,
  uploadCarImage,
} from './carController.js'

export const carRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

carRoutes.get('/', optionalAuthenticate, listCars)
carRoutes.get('/photos/:photoId', sendCarPhoto)
carRoutes.get('/:id/schedule', getCarSchedule)
carRoutes.get('/:id/availability', getCarAvailability)
carRoutes.get('/:id', optionalAuthenticate, getCar)
carRoutes.post('/', onlyAdmins, postCar)
carRoutes.post('/images', onlyAdmins, carPhotoUpload, uploadCarImage)
carRoutes.put('/:id', onlyAdmins, putCar)
carRoutes.delete('/:id', onlyAdmins, removeCar)
