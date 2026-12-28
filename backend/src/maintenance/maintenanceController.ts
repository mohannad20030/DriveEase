import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { validate } from '../middleware/validate.js'
import { createMaintenance, deleteMaintenance, getCarCalendar, listMaintenance, updateMaintenance, }
from './maintenanceService.js'
import { listMaintenanceQuerySchema, maintenanceCarParamsSchema, maintenanceIdParamsSchema, maintenanceInputSchema,}
from './maintenanceValidation.js'

// Sends the list of maintenance to the admin, page by page.
export async function getMaintenanceList(req: Request, res: Response) {
  const query = validate(listMaintenanceQuerySchema, req.query)
  const result = await listMaintenance(query)
  return res.json(result)
}

// Sends the bookings and the maintenance of one car.
export async function getCalendarOfCar(req: Request, res: Response) {
  const { carId } = validate(maintenanceCarParamsSchema, req.params)
  const calendar = await getCarCalendar(carId)
  return res.json(calendar)
}

// Checks the input, adds a maintenance and saves it in the activity logs. Sends 201 (created).
export async function postMaintenance(req: Request, res: Response) {
  const input = validate(maintenanceInputSchema, req.body)
  const maintenance = await createMaintenance(input)
  await logActivity(req.user?.id, 'MAINTENANCE_ADDED', 'maintenance', maintenance.id)
  return res.status(201).json(maintenance)
}

// Checks the input, updates a maintenance and saves it in the activity logs.
export async function putMaintenance(req: Request, res: Response) {
  const { id } = validate(maintenanceIdParamsSchema, req.params)
  const input = validate(maintenanceInputSchema, req.body)
  const maintenance = await updateMaintenance(id, input)
  await logActivity(req.user?.id, 'MAINTENANCE_UPDATED', 'maintenance', id)
  return res.json(maintenance)
}

// Deletes a maintenance and saves it in the activity logs. Sends 204 (done, nothing to send back).
export async function removeMaintenance(req: Request, res: Response) {
  const { id } = validate(maintenanceIdParamsSchema, req.params)
  await deleteMaintenance(id)
  await logActivity(req.user?.id, 'MAINTENANCE_DELETED', 'maintenance', id)
  return res.status(204).end()
}
