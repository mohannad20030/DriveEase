import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { isAdminUser } from '../middleware/authorize.js'
import {
  checkCarAvailability,
  getCarScheduleService,
  createCar,
  deleteCar,
  getCarForAdmin,
  getCarPhoto,
  getVisibleCar,
  listActiveCars,
  listCarsForAdmin,
  saveCarPhoto,
  updateCar,
} from './carService.js'
import {
  adminListCarsQuerySchema,
  carAvailabilityQuerySchema,
  carIdParamsSchema,
  carInputSchema,
  carPhotoParamsSchema,
  listCarsQuerySchema,
} from './carValidation.js'

// Sends the list of cars. Admins can see every status, everyone else sees only active cars.
export async function listCars(req: Request, res: Response) {
  if (isAdminUser(req)) {
    const adminQuery = validate(adminListCarsQuerySchema, req.query)
    const result = await listCarsForAdmin(adminQuery)
    return res.json(result)
  }

  const query = validate(listCarsQuerySchema, req.query)
  const result = await listActiveCars(query)
  return res.json(result)
}

// Sends one car. Admins can see every car, everyone else only the visible ones.
export async function getCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)

  if (isAdminUser(req)) {
    const car = await getCarForAdmin(id)
    return res.json(car)
  }

  const car = await getVisibleCar(id)
  return res.json(car)
}

// Checks the input, adds a new car and saves it in the activity logs. Sends 201 (created).
export async function postCar(req: Request, res: Response) {
  const input = validate(carInputSchema, req.body)
  const car = await createCar(input)
  await logActivity(req.user?.id, 'CAR_ADDED', 'cars', car.id)
  return res.status(201).json(car)
}

// Checks the input, updates a car and saves it in the activity logs.
export async function putCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const input = validate(carInputSchema, req.body)
  const car = await updateCar(id, input)
  await logActivity(req.user?.id, 'CAR_UPDATED', 'cars', id)
  return res.json(car)
}

// Deletes a car and saves it in the activity logs. Sends 204 (done, nothing to send back).
export async function removeCar(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  await deleteCar(id)
  await logActivity(req.user?.id, 'CAR_DELETED', 'cars', id)
  return res.status(204).end()
}

// Saves an uploaded car photo and sends back its link.
export async function uploadCarImage(req: Request, res: Response) {
  if (!req.file) {
    throw new HttpError(400, 'Choose a photo to upload.', { image: 'Choose a photo to upload.' })
  }

  const imageUrl = await saveCarPhoto({ image: req.file.buffer, mimeType: req.file.mimetype })
  return res.status(201).json({ imageUrl })
}

// Sends a car photo to the browser, which can keep it so it loads faster next time.
export async function sendCarPhoto(req: Request, res: Response) {
  const { photoId } = validate(carPhotoParamsSchema, req.params)
  const photo = await getCarPhoto(photoId)

  res.setHeader('Content-Type', photo.mimeType)
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
  return res.send(photo.image)
}

// Tells the customer if the car is free for the chosen dates.
export async function getCarAvailability(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)
  const query = validate(carAvailabilityQuerySchema, req.query)

  const result = await checkCarAvailability(id, query)

  return res.json(result)
}

// Sends the dates when the car is busy.
export async function getCarSchedule(req: Request, res: Response) {
  const { id } = validate(carIdParamsSchema, req.params)

  const result = await getCarScheduleService(id)

  return res.json(result)
}
