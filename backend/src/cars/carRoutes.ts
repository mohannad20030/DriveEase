import { Router } from 'express'
import { listCars } from './carController.js'

export const carRoutes = Router()

carRoutes.get('/', listCars)
