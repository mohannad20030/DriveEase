import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { carConflict, currentUser, db, expireHolds, includesText, log, nextId, now, paginate, requireAdmin, save } from './mockDb'
import type { Paginated } from '../types/api'
import type { Availability, Car, CarFilters, CarInput } from '../types/car'
import { ACTIVE_ITEM_STATUSES, ACTIVE_MAINTENANCE_STATUSES } from '../utils/constants'

function withCategory(car: Omit<Car, 'categoryName'>): Car {
  return { ...car, categoryName: db().categories.find((c) => c.id === car.categoryId)?.name ?? null }
}

/** Public catalogue. Customers only see Active cars; admins can pass status to see every car. */
export function listCars(filters: CarFilters = {}): Promise<Paginated<Car>> {
  if (USE_MOCKS)
    return mock(() => {
      const isAdmin = currentUser(false)?.role === 'Admin'
      const status = isAdmin ? filters.status ?? 'All' : 'Active'
      let rows = db()
        .cars.map(withCategory)
        .filter((c) => status === 'All' || c.carStatus === status || (!isAdmin && c.carStatus === 'Under Maintenance'))
        .filter((c) => includesText([c.brand, c.model, `${c.brand} ${c.model}`, c.licensePlate], filters.search))
        .filter((c) => !filters.categoryId || c.categoryId === filters.categoryId)
        .filter((c) => !filters.transmission || c.transmission === filters.transmission)
        .filter((c) => !filters.fuelType || c.fuelType === filters.fuelType)
        .filter((c) => !filters.minSeats || c.seats >= filters.minSeats)
        .filter((c) => filters.minPrice === undefined || c.dailyPrice >= filters.minPrice)
        .filter((c) => filters.maxPrice === undefined || c.dailyPrice <= filters.maxPrice)
        .filter((c) => !filters.featureIds?.length || filters.featureIds.every((id) => c.features.some((f) => f.id === id)))
      const sorters: Record<string, (a: Car, b: Car) => number> = {
        newest: (a, b) => b.year - a.year || b.id - a.id,
        'price-asc': (a, b) => a.dailyPrice - b.dailyPrice,
        'price-desc': (a, b) => b.dailyPrice - a.dailyPrice,
        name: (a, b) => `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`),
      }
      rows = rows.sort(sorters[filters.sort ?? 'newest'])
      return paginate(rows, filters.page, filters.limit ?? 9)
    })
  return apiRequest('/cars', {
    query: { ...filters, featureIds: filters.featureIds?.length ? filters.featureIds : undefined },
  })
}

export function getCar(id: number): Promise<Car> {
  if (USE_MOCKS)
    return mock(() => {
      const car = db().cars.find((c) => c.id === id)
      if (!car) throw new ApiError(404, 'This car does not exist or was removed.')
      return withCategory(car)
    })
  return apiRequest(`/cars/${id}`)
}

export function checkAvailability(carId: number, startDate: string, endDate: string): Promise<Availability> {
  if (USE_MOCKS)
    return mock(() => {
      expireHolds()
      const reason = carConflict(carId, startDate, endDate)
      return { available: reason === null, reason }
    }, 200)
  return apiRequest(`/cars/${carId}/availability`, { query: { startDate, endDate } })
}

export interface BusyRange {
  startDate: string
  endDate: string
  reason: 'Booked' | 'Maintenance'
}

/** Upcoming periods when the car is not free, so customers can pick other dates. */
export function getCarSchedule(carId: number): Promise<BusyRange[]> {
  if (USE_MOCKS)
    return mock(() => {
      expireHolds()
      const d = db()
      const nowIso = now()
      const booked = d.bookings.flatMap((b) =>
        b.items
          .filter((i) => i.carId === carId && ACTIVE_ITEM_STATUSES.includes(i.itemStatus) && i.endDate > nowIso)
          .map((i) => ({ startDate: i.startDate, endDate: i.endDate, reason: 'Booked' as const })),
      )
      const maintenance = d.maintenance
        .filter((m) => m.carId === carId && ACTIVE_MAINTENANCE_STATUSES.includes(m.maintenanceStatus) && m.endDate > nowIso)
        .map((m) => ({ startDate: m.startDate, endDate: m.endDate, reason: 'Maintenance' as const }))
      return [...booked, ...maintenance].sort((a, b) => a.startDate.localeCompare(b.startDate))
    }, 150)
  return apiRequest(`/cars/${carId}/schedule`)
}

function validateCar(input: CarInput, id?: number) {
  const errors: Record<string, string> = {}
  if (!input.brand.trim()) errors.brand = 'Required.'
  if (!input.model.trim()) errors.model = 'Required.'
  if (!input.licensePlate.trim()) errors.licensePlate = 'Required.'
  if (!input.description.trim()) errors.description = 'Required.'
  if (!(input.dailyPrice > 0)) errors.dailyPrice = 'Must be more than 0.'
  if (db().cars.some((c) => c.id !== id && c.licensePlate.toLowerCase() === input.licensePlate.trim().toLowerCase())) {
    errors.licensePlate = 'Another car already has this plate.'
  }
  if (Object.keys(errors).length) throw new ApiError(400, 'Please fix the highlighted fields.', errors)
}

function buildCar(id: number, input: CarInput, createdAt: string): Omit<Car, 'categoryName'> {
  const { featureIds, images, ...fields } = input
  const d = db()
  return {
    ...fields,
    id,
    licensePlate: input.licensePlate.trim().toUpperCase(),
    createdAt,
    features: d.features.filter((f) => featureIds.includes(f.id)),
    images: images.map((img, index) => ({
      id: nextId(),
      carId: id,
      imageUrl: img.imageUrl,
      imageType: img.imageType,
      isPrimary: img.isPrimary || (index === 0 && !images.some((x) => x.isPrimary)),
    })),
  }
}

export function createCar(input: CarInput): Promise<Car> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      validateCar(input)
      const car = buildCar(nextId(), input, now())
      db().cars.push(car)
      log(admin.id, 'Added car', 'cars', car.id)
      save()
      return withCategory(car)
    })
  return apiRequest('/cars', { method: 'POST', body: input })
}

export function updateCar(id: number, input: CarInput): Promise<Car> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      validateCar(input, id)
      const d = db()
      const index = d.cars.findIndex((c) => c.id === id)
      if (index < 0) throw new ApiError(404, 'Car not found.')
      d.cars[index] = buildCar(id, input, d.cars[index].createdAt)
      log(admin.id, 'Updated car', 'cars', id)
      save()
      return withCategory(d.cars[index])
    })
  return apiRequest(`/cars/${id}`, { method: 'PUT', body: input })
}

export function deleteCar(id: number): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      const hasBookings = d.bookings.some((b) => b.items.some((i) => i.carId === id))
      if (hasBookings) {
        throw new ApiError(409, 'This car has bookings, so it can’t be deleted. Set its status to Retired instead.')
      }
      d.cars = d.cars.filter((c) => c.id !== id)
      d.maintenance = d.maintenance.filter((m) => m.carId !== id)
      log(admin.id, 'Deleted car', 'cars', id)
      save()
    })
  return apiRequest(`/cars/${id}`, { method: 'DELETE' })
}
