import { findCarById } from '../cars/carRepository.js'
import { HttpError } from '../errors/httpError.js'
import { isForeignKeyViolation } from '../utils/databaseErrors.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import {
  deleteMaintenanceById,
  findMaintenance,
  findMaintenanceById,
  findOpenBookingsOfCar,
  findOpenMaintenanceOfCar,
  insertMaintenance,
  updateMaintenanceById,
  type CarBooking,
  type Maintenance,
} from './maintenanceRepository.js'
import type { ListMaintenanceQuery, MaintenanceInput } from './maintenanceValidation.js'

const CAR_NOT_FOUND_MESSAGE = 'This car does not exist.'
const MAINTENANCE_NOT_FOUND_MESSAGE = 'Maintenance not found.'

export interface CarCalendar {
  carId: number
  carName: string
  bookings: CarBooking[]
  maintenance: Maintenance[]
}

// If the car does not exist, changes the database error into a clear 400 message.
function toFriendlySaveError(error: unknown): unknown {
  if (isForeignKeyViolation(error)) {
    return new HttpError(400, CAR_NOT_FOUND_MESSAGE, { carId: CAR_NOT_FOUND_MESSAGE })
  }
  return error
}

// Gets a maintenance, or sends 404 if it does not exist.
async function getMaintenance(id: number): Promise<Maintenance> {
  const maintenance = await findMaintenanceById(id)
  if (!maintenance) {
    throw new HttpError(404, MAINTENANCE_NOT_FOUND_MESSAGE)
  }
  return maintenance
}

// Gets one page of maintenance for the admin.
export async function listMaintenance(query: ListMaintenanceQuery): Promise<Paginated<Maintenance>> {
  const { page, limit, status, search } = query
  const { rows, total } = await findMaintenance({ status, search }, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Adds a maintenance, then returns it with all its details.
export async function createMaintenance(input: MaintenanceInput): Promise<Maintenance> {
  let newId: number
  try {
    newId = await insertMaintenance(input)
  } catch (error) {
    throw toFriendlySaveError(error)
  }
  return getMaintenance(newId)
}

// Updates a maintenance, or sends 404 if it does not exist.
export async function updateMaintenance(id: number, input: MaintenanceInput): Promise<Maintenance> {
  let wasUpdated: boolean
  try {
    wasUpdated = await updateMaintenanceById(id, input)
  } catch (error) {
    throw toFriendlySaveError(error)
  }

  if (!wasUpdated) {
    throw new HttpError(404, MAINTENANCE_NOT_FOUND_MESSAGE)
  }
  return getMaintenance(id)
}

// Deletes a maintenance, or sends 404 if it does not exist.
export async function deleteMaintenance(id: number): Promise<void> {
  const wasDeleted = await deleteMaintenanceById(id)
  if (!wasDeleted) {
    throw new HttpError(404, MAINTENANCE_NOT_FOUND_MESSAGE)
  }
}

// Puts the open bookings and the maintenance of one car together, so the admin sees when it is busy.
export async function getCarCalendar(carId: number): Promise<CarCalendar> {
  const car = await findCarById(carId)
  if (!car) {
    throw new HttpError(404, CAR_NOT_FOUND_MESSAGE)
  }

  const bookings = await findOpenBookingsOfCar(carId)
  const maintenance = await findOpenMaintenanceOfCar(carId)

  return { carId, carName: `${car.brand} ${car.model}`, bookings, maintenance }
}
