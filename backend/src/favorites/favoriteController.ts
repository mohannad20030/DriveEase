import type { Request, Response } from 'express'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import { addFavoriteCar, listFavoriteCars, removeFavoriteCar } from './favoriteService.js'

// Sends the favorite cars of the logged-in customer.
export async function getMyFavorites(req: Request, res: Response) {
  const cars = await listFavoriteCars(getLoggedInUser(req).id)
  return res.json(cars)
}

// Adds a car to the favorites. Sends 204 (done, nothing to send back).
export async function putFavorite(req: Request, res: Response) {
  await addFavoriteCar(getLoggedInUser(req).id, getIdFromUrl(req, 'carId'))
  return res.status(204).end()
}

// Removes a car from the favorites. Sends 204 (done, nothing to send back).
export async function removeFavorite(req: Request, res: Response) {
  await removeFavoriteCar(getLoggedInUser(req).id, getIdFromUrl(req, 'carId'))
  return res.status(204).end()
}
