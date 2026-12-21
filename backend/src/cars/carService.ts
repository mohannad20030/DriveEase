import { isCarAvailable } from '../maintenance/maintenanceRepository.js'
import type { CarAvailabilityQuery } from './carValidation.js'
import { HttpError } from '../errors/httpError.js'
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
import type { AdminListCarsQuery, CAR_SORTS, CarInput, ListCarsQuery } from './carValidation.js'

export type CarSort = (typeof CAR_SORTS)[number]

/** A car as the API sends it. Matches the Car type in the frontend (src/types/car.ts). */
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

// PostgreSQL sends DECIMAL columns as strings to avoid rounding; the API sends numbers.
const toNumber = (value: string | null): number | null => (value === null ? null : Number(value))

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
    weeklyPrice: toNumber(row.weekly_price),
    monthlyPrice: toNumber(row.monthly_price),
    transmission: row.transmission,
    fuelType: row.fuel_type,
    engineCapacity: row.engine_capacity,
    horsepower: row.horsepower,
    fuelConsumption: toNumber(row.fuel_consumption),
    seats: row.seats,
    doors: row.doors,
    mileagePolicy: row.mileage_policy,
    carStatus: row.car_status,
    createdAt: row.created_at.toISOString(),
    images: row.images,
    features: row.features,
  }
}

/** Customers only ever see cars that are available to rent, narrowed by their search and filters. */
export async function listActiveCars(query: ListCarsQuery): Promise<Paginated<Car>> {
  const { page, limit, sort, ...filters } = query
  const { rows, total } = await findCarsByStatus({
    status: 'Active',
    filters,
    sort,
    limit,
    offset: toOffset(page, limit),
  })
  return toPaginated(rows.map(toCar), total, page, limit)
}

/**
 * Statuses a customer may open the details page for. Under Maintenance stays
 * visible so saved links still work; the availability check stops bookings.
 * TODO (after SCRUM-13 login): let admins see cars of every status.
 */
const VISIBLE_STATUSES = new Set(['Active', 'Under Maintenance'])

export async function getVisibleCar(id: number): Promise<Car> {
  const row = await findCarById(id)
  if (!row || !VISIBLE_STATUSES.has(row.car_status)) {
    throw new HttpError(404, 'This car does not exist or was removed.')
  }
  return toCar(row)
}

// ---------- Admin ----------

const CAR_NOT_FOUND = 'Car not found.'

/** Admins see cars of every status, and their search also matches license plates. */
export async function listCarsForAdmin(query: AdminListCarsQuery): Promise<Paginated<Car>> {
  const { page, limit, sort, status, ...filters } = query
  const { rows, total } = await findCarsByStatus({
    status: status === 'All' ? null : status,
    filters,
    searchPlates: true,
    sort,
    limit,
    offset: toOffset(page, limit),
  })
  return toPaginated(rows.map(toCar), total, page, limit)
}

/** Admins can open any car, whatever its status. */
export async function getCarForAdmin(id: number): Promise<Car> {
  const row = await findCarById(id)
  if (!row) throw new HttpError(404, CAR_NOT_FOUND)
  return toCar(row)
}

/** Clear messages when a category or feature id doesn't exist. */
async function assertReferencesExist(car: CarInput): Promise<void> {
  const details: Record<string, string> = {}
  if (car.categoryId !== null && (await countExisting('categories', [car.categoryId])) === 0) {
    details.categoryId = 'This category does not exist.'
  }
  if ((await countExisting('features', car.featureIds)) !== car.featureIds.length) {
    details.featureIds = 'One or more of these features do not exist.'
  }
  if (Object.keys(details).length) throw new HttpError(400, 'Some of the values sent are not valid.', details)
}

/** Turns database rule violations into clear 409 and 400 errors. */
function explainSaveError(error: unknown): never {
  if (isUniqueViolation(error, 'cars_license_plate_key')) {
    throw new HttpError(409, 'Another car already has this license plate.', {
      licensePlate: 'Another car already has this license plate.',
    })
  }
  // A category or feature was deleted while this car was being saved.
  if (isForeignKeyViolation(error)) {
    throw new HttpError(400, 'A category or feature of this car no longer exists. Reload and try again.')
  }
  throw error
}

export async function createCar(car: CarInput): Promise<Car> {
  await assertReferencesExist(car)
  try {
    const id = await insertCar(car)
    return toCar((await findCarById(id))!)
  } catch (error) {
    explainSaveError(error)
  }
}

export async function updateCar(id: number, car: CarInput): Promise<Car> {
  await assertReferencesExist(car)
  let updated: boolean
  try {
    updated = await updateCarById(id, car)
  } catch (error) {
    explainSaveError(error)
  }
  if (!updated) throw new HttpError(404, CAR_NOT_FOUND)
  return toCar((await findCarById(id))!)
}

/** Cars that were ever booked keep their history: they can only be set to Retired. */
export async function deleteCar(id: number): Promise<void> {
  if (await carHasBookings(id)) {
    throw new HttpError(409, 'This car has bookings, so it can’t be deleted. Set its status to Retired instead.')
  }
  try {
    if (!(await deleteCarById(id))) throw new HttpError(404, CAR_NOT_FOUND)
  } catch (error) {
    // A booking for this car was made at the same moment.
    if (isForeignKeyViolation(error)) {
      throw new HttpError(409, 'This car has bookings, so it can’t be deleted. Set its status to Retired instead.')
    }
    throw error
  }
}

export async function checkCarAvailability(
  carId: number,
  query: CarAvailabilityQuery
): Promise<{ carId: number; startDate: string; endDate: string; isAvailable: boolean }> {
  const car = await findCarById(carId)

  if (!car) {
    throw new HttpError(404, 'This car does not exist.')
  }

  const isAvailable = await isCarAvailable(carId, query.startDate, query.endDate)

  return {
    carId,
    startDate: query.startDate,
    endDate: query.endDate,
    isAvailable,
  }
}

