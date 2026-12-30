import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../activityLogs/activityLogRepository.js', () => ({ insertActivityLog: vi.fn() }))
vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
}))
vi.mock('../cars/carRepository.js', () => ({
  findCarById: vi.fn(),
}))
vi.mock('./maintenanceRepository.js', () => ({
  findMaintenance: vi.fn(),
  findMaintenanceById: vi.fn(),
  insertMaintenance: vi.fn(),
  updateMaintenanceById: vi.fn(),
  deleteMaintenanceById: vi.fn(),
  findOpenBookingsOfCar: vi.fn(),
  findOpenMaintenanceOfCar: vi.fn(),
}))

import { app } from '../app.js'
import { findAuthUserById } from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'
import { findCarById } from '../cars/carRepository.js'
import { HttpError } from '../errors/httpError.js'
import * as maintenanceRepository from './maintenanceRepository.js'

process.env.JWT_SECRET = TEST_JWT_SECRET
const repository = vi.mocked(maintenanceRepository)

const oilChange = {
  carId: 3,
  startDate: '2090-01-05T08:00:00.000Z',
  endDate: '2090-01-06T08:00:00.000Z',
  description: 'Oil change',
  maintenanceStatus: 'Scheduled' as const,
}

const savedOilChange = {
  ...oilChange,
  id: 1,
  carName: 'Kia Rio',
  startDate: new Date(oilChange.startDate),
  endDate: new Date(oilChange.endDate),
}

const oilChangeResponse = { ...oilChange, id: 1, carName: 'Kia Rio' }

function asAdmin() {
  return request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)
}

function asCustomer() {
  return request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(findAuthUserById).mockImplementation(findTestUser)
  repository.findMaintenanceById.mockResolvedValue(savedOilChange)
})

describe('only admins can use /api/maintenance', () => {
  const requests = [
    { name: 'list', method: 'get', url: '/api/maintenance' },
    { name: 'calendar', method: 'get', url: '/api/maintenance/cars/3/calendar' },
    { name: 'create', method: 'post', url: '/api/maintenance' },
    { name: 'edit', method: 'put', url: '/api/maintenance/1' },
    { name: 'delete', method: 'delete', url: '/api/maintenance/1' },
  ] as const

  it.each(requests)('$name: 401 for a visitor and 403 for a customer', async ({ method, url }) => {
    expect((await request(app)[method](url)).status).toBe(401)
    expect((await asCustomer()[method](url)).status).toBe(403)
  })
})

describe('GET /api/maintenance', () => {
  it('returns one page, using the filters', async () => {
    repository.findMaintenance.mockResolvedValue({ rows: [savedOilChange], total: 11 })

    const res = await asAdmin().get('/api/maintenance').query({ page: 2, limit: 10, status: 'Scheduled', search: 'kia' })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ data: [oilChangeResponse], page: 2, limit: 10, total: 11, totalPages: 2 })
    expect(repository.findMaintenance).toHaveBeenCalledWith({ status: 'Scheduled', search: 'kia' }, 10, 10)
  })

  it('refuses an unknown status', async () => {
    expect((await asAdmin().get('/api/maintenance?status=Broken')).status).toBe(400)
  })
})

describe('POST /api/maintenance', () => {
  it('saves the maintenance and returns it with the car name', async () => {
    repository.insertMaintenance.mockResolvedValue(1)

    const res = await asAdmin().post('/api/maintenance').send(oilChange)

    expect(res.status).toBe(201)
    expect(res.body).toEqual(oilChangeResponse)
    expect(repository.insertMaintenance).toHaveBeenCalledWith(oilChange)
  })

  it.each([
    { problem: 'no car', change: { carId: undefined }, field: 'carId' },
    { problem: 'a start that is not a date', change: { startDate: 'tomorrow' }, field: 'startDate' },
    { problem: 'an end before the start', change: { endDate: '2090-01-01T08:00:00.000Z' }, field: 'endDate' },
    { problem: 'an end equal to the start', change: { endDate: oilChange.startDate }, field: 'endDate' },
    { problem: 'an unknown status', change: { maintenanceStatus: 'Broken' }, field: 'maintenanceStatus' },
  ])('refuses $problem', async ({ change, field }) => {
    const res = await asAdmin().post('/api/maintenance').send({ ...oilChange, ...change })

    expect(res.status).toBe(400)
    expect(Object.keys(res.body.details)).toEqual([field])
    expect(repository.insertMaintenance).not.toHaveBeenCalled()
  })

  it('explains when the car does not exist', async () => {
    repository.insertMaintenance.mockRejectedValue({ code: '23503' })

    const res = await asAdmin().post('/api/maintenance').send(oilChange)

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ carId: 'This car does not exist.' })
  })
})

describe('maintenance on dates that are already booked', () => {
  const alreadyBooked = new HttpError(409, 'This car is already booked on these dates (booking #8). Choose other dates.')

  it('answers 409 and tells the admin which booking it is', async () => {
    repository.insertMaintenance.mockRejectedValue(alreadyBooked)
    repository.updateMaintenanceById.mockRejectedValue(alreadyBooked)

    const added = await asAdmin().post('/api/maintenance').send(oilChange)
    const edited = await asAdmin().put('/api/maintenance/1').send(oilChange)

    expect(added.status).toBe(409)
    expect(edited.status).toBe(409)
    expect(JSON.stringify(added.body)).toContain('booking #8')
  })
})

describe('PUT and DELETE /api/maintenance/:id', () => {
  it('saves the changes', async () => {
    repository.updateMaintenanceById.mockResolvedValue(true)

    const res = await asAdmin().put('/api/maintenance/1').send(oilChange)

    expect(res.status).toBe(200)
    expect(repository.updateMaintenanceById).toHaveBeenCalledWith(1, oilChange)
  })

  it('deletes the maintenance', async () => {
    repository.deleteMaintenanceById.mockResolvedValue(true)

    expect((await asAdmin().delete('/api/maintenance/1')).status).toBe(204)
  })

  it('answers 404 when the maintenance does not exist', async () => {
    repository.updateMaintenanceById.mockResolvedValue(false)
    repository.deleteMaintenanceById.mockResolvedValue(false)

    expect((await asAdmin().put('/api/maintenance/99').send(oilChange)).status).toBe(404)
    expect((await asAdmin().delete('/api/maintenance/99')).status).toBe(404)
  })
})

describe('GET /api/maintenance/cars/:carId/calendar', () => {
  it('returns the bookings and maintenance of one car', async () => {
    const booking = {
      bookingId: 8,
      customerName: 'Sara Haddad',
      startDate: new Date('2090-02-01T08:00:00.000Z'),
      endDate: new Date('2090-02-03T08:00:00.000Z'),
      itemStatus: 'Approved',
    }
    vi.mocked(findCarById).mockResolvedValue({ id: 3, brand: 'Kia', model: 'Rio' } as never)
    repository.findOpenBookingsOfCar.mockResolvedValue([booking])
    repository.findOpenMaintenanceOfCar.mockResolvedValue([savedOilChange])

    const res = await asAdmin().get('/api/maintenance/cars/3/calendar')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      carId: 3,
      carName: 'Kia Rio',
      bookings: [{ bookingId: 8, customerName: 'Sara Haddad', itemStatus: 'Approved' }],
      maintenance: [oilChangeResponse],
    })
  })

  it('answers 404 for a car that does not exist', async () => {
    vi.mocked(findCarById).mockResolvedValue(null)

    expect((await asAdmin().get('/api/maintenance/cars/99/calendar')).status).toBe(404)
  })
})
