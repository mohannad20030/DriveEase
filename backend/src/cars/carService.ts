import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { findCarsByStatus, type CarRow } from './carRepository.js'
import type { CAR_SORTS, ListCarsQuery } from './carValidation.js'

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

/** Customers only ever see cars that are available to rent. */
export async function listActiveCars(query: ListCarsQuery): Promise<Paginated<Car>> {
  const { page, limit, sort } = query
  const { rows, total } = await findCarsByStatus({ status: 'Active', sort, limit, offset: toOffset(page, limit) })
  return toPaginated(rows.map(toCar), total, page, limit)
}
