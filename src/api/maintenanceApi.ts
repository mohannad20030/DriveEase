import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { carName, db, includesText, log, nextId, paginate, requireAdmin, save } from './mockDb'
import type { Paginated } from '../types/api'
import type { Maintenance, MaintenanceInput, MaintenanceStatus } from '../types/maintenance'
import { ACTIVE_ITEM_STATUSES, ACTIVE_MAINTENANCE_STATUSES } from '../utils/constants'
import { rangesOverlap } from '../utils/calculateRentalPrice'

export interface MaintenanceQuery {
  page?: number
  limit?: number
  status?: MaintenanceStatus | ''
  search?: string
}

const withCar = (m: Omit<Maintenance, 'carName'>): Maintenance => ({ ...m, carName: carName(m.carId) })

function validate(input: MaintenanceInput, id?: number) {
  const d = db()
  if (!d.cars.some((c) => c.id === input.carId)) throw new ApiError(400, 'Choose a car.', { carId: 'Required.' })
  if (new Date(input.endDate) <= new Date(input.startDate)) {
    throw new ApiError(400, 'The end date must be after the start date.', { endDate: 'Must be after the start.' })
  }
  if (!ACTIVE_MAINTENANCE_STATUSES.includes(input.maintenanceStatus)) return
  const overlapping = d.maintenance.find(
    (m) => m.id !== id && m.carId === input.carId && ACTIVE_MAINTENANCE_STATUSES.includes(m.maintenanceStatus) && rangesOverlap(m.startDate, m.endDate, input.startDate, input.endDate),
  )
  if (overlapping) throw new ApiError(409, 'This car already has maintenance scheduled during these dates.')
  const booked = d.bookings.some((b) =>
    b.items.some((i) => i.carId === input.carId && ACTIVE_ITEM_STATUSES.includes(i.itemStatus) && rangesOverlap(i.startDate, i.endDate, input.startDate, input.endDate)),
  )
  if (booked) throw new ApiError(409, 'This car has an active booking during these dates. Pick other dates.')
}

function syncCarStatus(carId: number) {
  const d = db()
  const car = d.cars.find((c) => c.id === carId)
  if (!car || car.carStatus === 'Retired' || car.carStatus === 'Inactive') return
  car.carStatus = d.maintenance.some((m) => m.carId === carId && m.maintenanceStatus === 'In Progress') ? 'Under Maintenance' : 'Active'
}

export function listMaintenance(query: MaintenanceQuery): Promise<Paginated<Maintenance>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const rows = db()
        .maintenance.map(withCar)
        .filter((m) => !query.status || m.maintenanceStatus === query.status)
        .filter((m) => includesText([m.carName, m.description], query.search))
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/maintenance', { query: { ...query } })
}

export function createMaintenance(input: MaintenanceInput): Promise<Maintenance> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      validate(input)
      const record = { ...input, id: nextId() }
      db().maintenance.push(record)
      syncCarStatus(input.carId)
      log(admin.id, 'Scheduled maintenance', 'maintenance', record.id)
      save()
      return withCar(record)
    })
  return apiRequest('/maintenance', { method: 'POST', body: input })
}

export function updateMaintenance(id: number, input: MaintenanceInput): Promise<Maintenance> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      validate(input, id)
      const record = db().maintenance.find((m) => m.id === id)
      if (!record) throw new ApiError(404, 'Maintenance record not found.')
      const oldCar = record.carId
      Object.assign(record, input)
      syncCarStatus(oldCar)
      syncCarStatus(input.carId)
      log(admin.id, `Updated maintenance (${input.maintenanceStatus})`, 'maintenance', id)
      save()
      return withCar(record)
    })
  return apiRequest(`/maintenance/${id}`, { method: 'PUT', body: input })
}

export function deleteMaintenance(id: number): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const d = db()
      const record = d.maintenance.find((m) => m.id === id)
      d.maintenance = d.maintenance.filter((m) => m.id !== id)
      if (record) syncCarStatus(record.carId)
      log(admin.id, 'Deleted maintenance', 'maintenance', id)
      save()
    })
  return apiRequest(`/maintenance/${id}`, { method: 'DELETE' })
}
