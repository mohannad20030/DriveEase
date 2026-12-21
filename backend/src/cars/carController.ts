import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { isAdminRequest } from '../middleware/temporaryAdminGuard.js'
import {
  checkCarAvailability,
  createCar,
  deleteCar,
  getCarForAdmin,
  getVisibleCar,
  listActiveCars,
  listCarsForAdmin,
  updateCar,
} from './carService.js'
import {
  adminListCarsQuerySchema,
  carAvailabilityQuerySchema,
  carIdParamsSchema,
  carInputSchema,
  listCarsQuerySchema,
} from './carValidation.js'

/** GET /api/cars?page=&limit=&sort=&search=... Customers see Active cars; admins can pick a status. */
export async function listCars(req: Request, res: Response) {
  if (isAdminRequest(req)) {
    return res.json(await listCarsForAdmin(validate(adminListCarsQuerySchema, req.query)))
  }
  const query = validate(listCarsQuerySchema, req.query)
  const result = await listActiveCars(query)
  return res.json(result)
}

/** GET /api/cars/:id */
export async function getCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const car = isAdminRequest(req) ? await getCarForAdmin(id) : await getVisibleCar(id)
  return res.json(car)
}

/** POST /api/cars (admin) */
export async function postCar(req: Request, res: Response) {
  const car = validate(carInputSchema, req.body)
  return res.status(201).json(await createCar(car))
}

/** PUT /api/cars/:id (admin) */
export async function putCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const car = validate(carInputSchema, req.body)
  return res.json(await updateCar(id, car))
}

/** DELETE /api/cars/:id (admin) */
export async function removeCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  await deleteCar(id)
  return res.status(204).end()
}

/** POST /api/cars/images (admin): upload one photo, get back its URL for the car form. */
export async function uploadCarImage(req: Request, res: Response) {
  if (!req.file) throw new HttpError(400, 'Choose a photo to upload.', { image: 'Choose a photo to upload.' })
  // A full address, because the website runs on a different port from this API.
  return res.status(201).json({ imageUrl: `${req.protocol}://${req.get('host')}/uploads/cars/${req.file.filename}` })
}

/** GET /api/cars/:id/availability?startDate=&endDate= */
export async function getCarAvailability(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const query = validate(carAvailabilityQuerySchema, req.query)

  const result = await checkCarAvailability(id, query)

  return res.json(result)
}
