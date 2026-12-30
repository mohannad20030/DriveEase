/**
 * Tests for GET /api/cars that run without a database.
 *
 * The repository (the only file that talks to PostgreSQL) is replaced with a
 * fake, so these tests check the route, validation, business rules and the
 * response shape, and run in a second on any computer.
 */
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./carRepository.js', () => ({ findCarsByStatus: vi.fn(), findCarById: vi.fn() }))

import { app } from '../app.js'
import { findCarsByStatus, type CarRow } from './carRepository.js'

const findCars = vi.mocked(findCarsByStatus)

/** A database row for one car. Pass only the columns a test cares about. */
function carRow(overrides: Partial<CarRow> = {}): CarRow {
  return {
    id: 1,
    category_id: 2,
    category_name: 'SUV',
    brand: 'Toyota',
    model: 'RAV4',
    year: 2024,
    license_plate: 'B-234567',
    color: 'Grey',
    description: 'A family SUV.',
    daily_price: '70.00',
    weekly_price: '420.00',
    monthly_price: '1500.00',
    transmission: 'Automatic',
    fuel_type: 'Hybrid',
    engine_capacity: '2.5L',
    horsepower: 219,
    fuel_consumption: '7.8',
    seats: 5,
    doors: 5,
    mileage_policy: 'Unlimited mileage',
    car_status: 'Active',
    created_at: new Date('2026-12-19T18:00:00.000Z'),
    average_rating: null,
    review_count: 0,
    images: [{ id: 10, carId: 1, imageUrl: 'https://example.com/rav4.jpg', imageType: 'Exterior', isPrimary: true }],
    features: [{ id: 3, name: 'GPS', description: null }],
    ...overrides,
  }
}

beforeEach(() => {
  findCars.mockReset()
  findCars.mockResolvedValue({ rows: [carRow()], total: 1 })
})

describe('GET /api/cars', () => {
  it('returns the first page of cars with the default page size', async () => {
    const res = await request(app).get('/api/cars')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ page: 1, limit: 9, total: 1, totalPages: 1 })
    expect(res.body.data).toHaveLength(1)
  })

  it('only asks the database for Active cars', async () => {
    await request(app).get('/api/cars')

    expect(findCars).toHaveBeenCalledWith({ status: 'Active', filters: {}, sort: 'newest', limit: 9, offset: 0 })
  })

  it('skips the cars of earlier pages', async () => {
    findCars.mockResolvedValue({ rows: [carRow()], total: 16 })

    const res = await request(app).get('/api/cars?page=2')

    expect(findCars).toHaveBeenCalledWith(expect.objectContaining({ limit: 9, offset: 9 }))
    expect(res.body).toMatchObject({ page: 2, limit: 9, total: 16, totalPages: 2 })
  })

  it('uses the page size the client asks for', async () => {
    findCars.mockResolvedValue({ rows: [], total: 16 })

    const res = await request(app).get('/api/cars?page=3&limit=5')

    expect(findCars).toHaveBeenCalledWith(expect.objectContaining({ limit: 5, offset: 10 }))
    expect(res.body).toMatchObject({ page: 3, limit: 5, total: 16, totalPages: 4 })
  })

  it.each(['newest', 'price-asc', 'price-desc', 'name'])('passes sort=%s to the database', async (sort) => {
    await request(app).get(`/api/cars?sort=${sort}`)

    expect(findCars).toHaveBeenCalledWith(expect.objectContaining({ sort }))
  })

  it('returns an empty list, not an error, for a page past the end', async () => {
    findCars.mockResolvedValue({ rows: [], total: 16 })

    const res = await request(app).get('/api/cars?page=9')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ data: [], page: 9, limit: 9, total: 16, totalPages: 2 })
  })

  it('reports one page when there are no cars at all', async () => {
    findCars.mockResolvedValue({ rows: [], total: 0 })

    const res = await request(app).get('/api/cars')

    expect(res.body).toEqual({ data: [], page: 1, limit: 9, total: 0, totalPages: 1 })
  })

  it('sends each car in the shape the frontend expects', async () => {
    const res = await request(app).get('/api/cars')

    expect(res.body.data[0]).toEqual({
      id: 1,
      categoryId: 2,
      categoryName: 'SUV',
      brand: 'Toyota',
      model: 'RAV4',
      year: 2024,
      licensePlate: 'B-234567',
      color: 'Grey',
      description: 'A family SUV.',
      dailyPrice: 70,
      weeklyPrice: 420,
      monthlyPrice: 1500,
      transmission: 'Automatic',
      fuelType: 'Hybrid',
      engineCapacity: '2.5L',
      horsepower: 219,
      fuelConsumption: 7.8,
      seats: 5,
      doors: 5,
      mileagePolicy: 'Unlimited mileage',
      carStatus: 'Active',
      createdAt: '2026-12-19T18:00:00.000Z',
      averageRating: null,
      reviewCount: 0,
      images: [{ id: 10, carId: 1, imageUrl: 'https://example.com/rav4.jpg', imageType: 'Exterior', isPrimary: true }],
      features: [{ id: 3, name: 'GPS', description: null }],
    })
  })

  it('turns prices into numbers and keeps missing ones as null', async () => {
    findCars.mockResolvedValue({
      rows: [carRow({ daily_price: '1100.50', weekly_price: null, monthly_price: null, fuel_consumption: null })],
      total: 1,
    })

    const car = (await request(app).get('/api/cars')).body.data[0]

    expect(car.dailyPrice).toBe(1100.5)
    expect(car.weeklyPrice).toBeNull()
    expect(car.monthlyPrice).toBeNull()
    expect(car.fuelConsumption).toBeNull()
  })

  it('ignores query parameters it does not know, and never lets customers choose the status', async () => {
    const res = await request(app).get('/api/cars?color=red&status=All')

    expect(res.status).toBe(200)
    expect(findCars).toHaveBeenCalledWith({ status: 'Active', filters: {}, sort: 'newest', limit: 9, offset: 0 })
  })

  describe('rejects invalid input with a message for each field', () => {
    it.each([
      ['page=0', 'page'],
      ['page=abc', 'page'],
      ['limit=0', 'limit'],
      ['limit=51', 'limit'],
      ['sort=cheapest', 'sort'],
    ])('?%s', async (query, field) => {
      const res = await request(app).get(`/api/cars?${query}`)

      expect(res.status).toBe(400)
      expect(res.body.error).toBe('Some of the values sent are not valid.')
      expect(res.body.details).toHaveProperty(field)
      expect(findCars).not.toHaveBeenCalled()
    })

    it('lists every invalid field at once', async () => {
      const res = await request(app).get('/api/cars?page=0&limit=500&sort=cheapest')

      expect(res.status).toBe(400)
      expect(Object.keys(res.body.details).sort()).toEqual(['limit', 'page', 'sort'])
    })
  })

  it('hides database errors from the client', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    findCars.mockRejectedValue(new Error('password authentication failed for user "neondb_owner"'))

    const res = await request(app).get('/api/cars')

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'Internal server error.' })
    consoleError.mockRestore()
  })
})
