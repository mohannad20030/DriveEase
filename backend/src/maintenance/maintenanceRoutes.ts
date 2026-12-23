import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import {
  getCalendarOfCar,
  getMaintenanceList,
  postMaintenance,
  putMaintenance,
  removeMaintenance,
} from './maintenanceController.js'

export const maintenanceRoutes = Router()

maintenanceRoutes.use(authenticate, authorize('Admin'))

maintenanceRoutes.get('/', getMaintenanceList)
maintenanceRoutes.get('/cars/:carId/calendar', getCalendarOfCar)
maintenanceRoutes.post('/', postMaintenance)
maintenanceRoutes.put('/:id', putMaintenance)
maintenanceRoutes.delete('/:id', removeMaintenance)
