import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import {
  createMaintenance,
  deleteMaintenance,
  getCarCalendar,
  listMaintenance,
  updateMaintenance,
} from './maintenanceService.js'
import {
  listMaintenanceQuerySchema,
  maintenanceCarParamsSchema,
  maintenanceIdParamsSchema,
  maintenanceInputSchema,
} from './maintenanceValidation.js'

export async function getMaintenanceList(req: Request, res: Response) {
  const query = validate(listMaintenanceQuerySchema, req.query)
  const result = await listMaintenance(query)
  return res.json(result)
}

export async function getCalendarOfCar(req: Request, res: Response) {
  const { carId } = validate(maintenanceCarParamsSchema, req.params)
  const calendar = await getCarCalendar(carId)
  return res.json(calendar)
}

export async function postMaintenance(req: Request, res: Response) {
  const input = validate(maintenanceInputSchema, req.body)
  const maintenance = await createMaintenance(input)
  return res.status(201).json(maintenance)
}

export async function putMaintenance(req: Request, res: Response) {
  const { id } = validate(maintenanceIdParamsSchema, req.params)
  const input = validate(maintenanceInputSchema, req.body)
  const maintenance = await updateMaintenance(id, input)
  return res.json(maintenance)
}

export async function removeMaintenance(req: Request, res: Response) {
  const { id } = validate(maintenanceIdParamsSchema, req.params)
  await deleteMaintenance(id)
  return res.status(204).end()
}
