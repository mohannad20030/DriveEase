import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { getVisibleCar, listActiveCars } from './carService.js'
import { carIdParamsSchema, listCarsQuerySchema } from './carValidation.js'

/** GET /api/cars?page=&limit=&sort= */
export async function listCars(req: Request, res: Response) {
  const query = validate(listCarsQuerySchema, req.query)
  const result = await listActiveCars(query)
  return res.json(result)
}

/** GET /api/cars/:id */
export async function getCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const car = await getVisibleCar(id)
  return res.json(car)
}
