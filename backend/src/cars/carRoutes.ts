import { Router } from 'express'
import { getCar, listCars } from './carController.js'

export const carRoutes = Router()

carRoutes.get('/', listCars)
carRoutes.get('/:id', getCar)
