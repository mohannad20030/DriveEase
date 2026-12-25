import { HttpError } from '../errors/httpError.js'
import {
  isCarAvailable,
  getCarSchedule,
  type BusyRange,
} from '../maintenance/maintenanceRepository.js'
import { isForeignKeyViolation, isUniqueViolation } from '../utils/databaseErrors.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import {
  carHasBookings,
  countExisting,
  deleteCarById,
  findCarById,
  findCarsByStatus,
  insertCar,
  updateCarById,
  type CarRow,
} from './carRepository.js'
import { findCarPhotoById, insertCarPhoto, type CarPhoto } from './carPhotoRepository.js'
import type { AdminListCarsQuery, CAR_SORTS, CarAvailabilityQuery, CarInput, ListCarsQuery } from './carValidation.js'

export type CarSort = (typeof CAR_SORTS)[number]

export interface Car {
  id: number
  categoryId: number | null
  categoryName: string | null
  brand: string
  model: string
  year: number
  licensePlate: string
  color: string | null
  description: string
  dailyPrice: number
  weeklyPrice: number | null
  monthlyPrice: number | null
  transmission: string
  fuelType: string
  engineCapacity: string | null
  horsepower: number | null
  fuelConsumption: number | null
  seats: number
  doors: number
  mileagePolicy: string | null
  carStatus: string
  createdAt: string
  images: CarRow['images']
  features: CarRow['features']
}

function decimalToNumber(value: string | null): number | null {
  if (value === null) return null
  return Number(value)
}

export function toCar(row: CarRow): Car {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    brand: row.brand,
    model: row.model,
    year: row.year,
    licensePlate: row.license_plate,
    color: row.color,
    description: row.description,
    dailyPrice: Number(row.daily_price),
    weeklyPrice: decimalToNumber(row.weekly_price),
    monthlyPrice: decimalToNumber(row.monthly_price),
    transmission: row.transmission,
    fuelType: row.fuel_type,
    engineCapacity: row.engine_capacity,
    horsepower: row.horsepower,
    fuelConsumption: decimalToNumber(row.fuel_consumption),
    seats: row.seats,
    doors: row.doors,
    mileagePolicy: row.mileage_policy,
    carStatus: row.car_status,
    createdAt: row.created_at.toISOString(),
    images: row.images,
    features: row.features,
  }
}

export async function listActiveCars(query: ListCarsQuery): Promise<Paginated<Car>> {
  const { page, limit, sort, ...filters } = query

  const result = await findCarsByStatus({
    status: 'Active',
    filters: filters,
    sort: sort,
    limit: limit,
    offset: toOffset(page, limit),
  })

  const cars = result.rows.map(toCar)
  return toPaginated(cars, result.total, page, limit)
}

const STATUSES_CUSTOMERS_CAN_SEE = ['Active', 'Under Maintenance']

export async function getVisibleCar(id: number): Promise<Car> {
  const row = await findCarById(id)

  if (!row || !STATUSES_CUSTOMERS_CAN_SEE.includes(row.car_status)) {
    throw new HttpError(404, 'This car does not exist or was removed.')
  }
  return toCar(row)
}

const CAR_NOT_FOUND_MESSAGE = 'Car not found.'
const CAR_HAS_BOOKINGS_MESSAGE = 'This car has bookings, so it can’t be deleted. Set its status to Retired instead.'

export async function listCarsForAdmin(query: AdminListCarsQuery): Promise<Paginated<Car>> {
  const { page, limit, sort, status, ...filters } = query

  let statusFilter: string | null = status
  if (status === 'All') {
    statusFilter = null
  }

  const result = await findCarsByStatus({
    status: statusFilter,
    filters: filters,
    searchPlates: true,
    sort: sort,
    limit: limit,
    offset: toOffset(page, limit),
  })

  const cars = result.rows.map(toCar)
  return toPaginated(cars, result.total, page, limit)
}

export async function getCarForAdmin(id: number): Promise<Car> {
  const row = await findCarById(id)

  if (!row) {
    throw new HttpError(404, CAR_NOT_FOUND_MESSAGE)
  }
  return toCar(row)
}

async function checkCategoryAndFeaturesExist(car: CarInput): Promise<void> {
  const details: Record<string, string> = {}

  if (car.categoryId !== null) {
    const categoryCount = await countExisting('categories', [car.categoryId])
    if (categoryCount === 0) {
      details.categoryId = 'This category does not exist.'
    }
  }

  const featureCount = await countExisting('features', car.featureIds)
  if (featureCount !== car.featureIds.length) {
    details.featureIds = 'One or more of these features do not exist.'
  }

  if (Object.keys(details).length > 0) {
    throw new HttpError(400, 'Some of the values sent are not valid.', details)
  }
}

function toFriendlySaveError(error: unknown): unknown {
  if (isUniqueViolation(error, 'cars_license_plate_key')) {
    return new HttpError(409, 'Another car already has this license plate.', {
      licensePlate: 'Another car already has this license plate.',
    })
  }
  if (isForeignKeyViolation(error)) {
    return new HttpError(400, 'A category or feature of this car no longer exists. Reload and try again.')
  }
  return error
}

async function getSavedCar(id: number): Promise<Car> {
  const row = await findCarById(id)
  if (!row) {
    throw new HttpError(404, CAR_NOT_FOUND_MESSAGE)
  }
  return toCar(row)
}

export async function createCar(car: CarInput): Promise<Car> {
  await checkCategoryAndFeaturesExist(car)

  let newCarId: number
  try {
    newCarId = await insertCar(car)
  } catch (error) {
    throw toFriendlySaveError(error)
  }

  return getSavedCar(newCarId)
}

export async function updateCar(id: number, car: CarInput): Promise<Car> {
  await checkCategoryAndFeaturesExist(car)

  let carWasFound: boolean
  try {
    carWasFound = await updateCarById(id, car)
  } catch (error) {
    throw toFriendlySaveError(error)
  }

  if (!carWasFound) {
    throw new HttpError(404, CAR_NOT_FOUND_MESSAGE)
  }
  return getSavedCar(id)
}

export async function deleteCar(id: number): Promise<void> {
  const hasBookings = await carHasBookings(id)
  if (hasBookings) {
    throw new HttpError(409, CAR_HAS_BOOKINGS_MESSAGE)
  }

  let wasDeleted: boolean
  try {
    wasDeleted = await deleteCarById(id)
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new HttpError(409, CAR_HAS_BOOKINGS_MESSAGE)
    }
    throw error
  }

  if (!wasDeleted) {
    throw new HttpError(404, CAR_NOT_FOUND_MESSAGE)
  }
}

export interface CarAvailability {
  available: boolean
  reason: string | null
}

export async function checkCarAvailability(carId: number, query: CarAvailabilityQuery): Promise<CarAvailability> {
  const car = await findCarById(carId)

  if (!car) {
    throw new HttpError(404, 'This car does not exist.')
  }

  const carIsFree = await isCarAvailable(carId, query.startDate, query.endDate)

  if (!carIsFree) {
    return { available: false, reason: 'This car is not free for these dates. Please choose other dates.' }
  }
  return { available: true, reason: null }
}

export async function getCarScheduleService(
  carId: number
): Promise<BusyRange[]> {
  const car = await findCarById(carId)

  if (!car) {
    throw new HttpError(404, 'This car does not exist.')
  }

  return getCarSchedule(carId)
}

export async function saveCarPhoto(photo: CarPhoto): Promise<string> {
  const photoId = await insertCarPhoto(photo)
  return `/api/cars/photos/${photoId}`
}

export async function getCarPhoto(photoId: string): Promise<CarPhoto> {
  const photo = await findCarPhotoById(photoId)
  if (!photo) {
    throw new HttpError(404, 'Photo not found.')
  }
  return photo
}
