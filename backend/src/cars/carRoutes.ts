import { Router } from 'express'
import { getCar, getCarAvailability, listCars } from './carController.js'

export const carRoutes = Router()

carRoutes.get('/', listCars)
carRoutes.get('/:id/availability', getCarAvailability)
carRoutes.get('/:id', getCar)
