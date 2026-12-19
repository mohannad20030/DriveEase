import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { listActiveCars } from './carService.js'
import { listCarsQuerySchema } from './carValidation.js'

/** GET /api/cars?page=&limit=&sort= */
export async function listCars(req: Request, res: Response) {
  const query = validate(listCarsQuerySchema, req.query)
  const result = await listActiveCars(query)
  return res.json(result)
}
