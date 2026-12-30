import { getVisibleCar, getVisibleCars, type Car } from '../cars/carService.js'
import { deleteFavorite, findFavoriteCarIds, insertFavorite } from './favoriteRepository.js'

// Gets the favorite cars of the user. Cars that customers cannot see are left out.
export async function listFavoriteCars(userId: number): Promise<Car[]> {
  const carIds = await findFavoriteCarIds(userId)
  return getVisibleCars(carIds)
}

// Adds a car to the favorites. Sends 404 if customers cannot see this car.
export async function addFavoriteCar(userId: number, carId: number): Promise<void> {
  await getVisibleCar(carId)
  await insertFavorite(userId, carId)
}

// Removes a car from the favorites.
export async function removeFavoriteCar(userId: number, carId: number): Promise<void> {
  await deleteFavorite(userId, carId)
}
