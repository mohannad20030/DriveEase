/**
 * Tests for GET /api/cars/:id that run without a database.
 *
 * The repository is replaced with a fake, so these tests check the route,
 * the id validation, who may see which car, and the response shape.
 */
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./carRepository.js', () => ({ findCarsByStatus: vi.fn(), findCarById: vi.fn() }))

import { app } from '../app.js'
import { findCarById, type CarRow } from './carRepository.js'

const findCar = vi.mocked(findCarById)

/** A database row for one car with two images. Pass only the columns a test cares about. */
function carRow(overrides: Partial<CarRow> = {}): CarRow {
  return {
    id: 2,
    category_id: 5,
    category_name: 'SUV',
    brand: 'Toyota',
    model: 'RAV4',
    year: 2024,
    license_plate: 'B-234567',
    color: 'Grey',
    description: 'A family SUV.',
    daily_price: '70.00',
    weekly_price: '420.00',
    monthly_price: '1540.00',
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
    images: [
      { id: 20, carId: 2, imageUrl: 'https://example.com/rav4-front.jpg', imageType: 'Exterior', isPrimary: true },
      { id: 21, carId: 2, imageUrl: 'https://example.com/rav4-seats.jpg', imageType: 'Interior', isPrimary: false },
    ],
    features: [
      { id: 2, name: 'Bluetooth', description: null },
      { id: 1, name: 'GPS', description: null },
    ],
    ...overrides,
  }
}

const NOT_FOUND = { error: 'This car does not exist or was removed.' }

beforeEach(() => {
  findCar.mockReset()
  findCar.mockResolvedValue(carRow())
})

describe('GET /api/cars/:id', () => {
  it('asks the database for the car with that id', async () => {
    await request(app).get('/api/cars/2')

    expect(findCar).toHaveBeenCalledWith(2)
  })

  it('returns the car with all its details, in the shape the frontend expects', async () => {
    const res = await request(app).get('/api/cars/2')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      id: 2,
      categoryId: 5,
      categoryName: 'SUV',
      brand: 'Toyota',
      model: 'RAV4',
      year: 2024,
      licensePlate: 'B-234567',
      color: 'Grey',
      description: 'A family SUV.',
      dailyPrice: 70,
      weeklyPrice: 420,
      monthlyPrice: 1540,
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
      images: [
        { id: 20, carId: 2, imageUrl: 'https://example.com/rav4-front.jpg', imageType: 'Exterior', isPrimary: true },
        { id: 21, carId: 2, imageUrl: 'https://example.com/rav4-seats.jpg', imageType: 'Interior', isPrimary: false },
      ],
      features: [
        { id: 2, name: 'Bluetooth', description: null },
        { id: 1, name: 'GPS', description: null },
      ],
    })
  })

  it('returns every image, not only the main one', async () => {
    const res = await request(app).get('/api/cars/2')

    expect(res.body.images.map((image: { imageType: string }) => image.imageType)).toEqual(['Exterior', 'Interior'])
  })

  it('returns a car with no images or features as empty lists', async () => {
    findCar.mockResolvedValue(carRow({ images: [], features: [] }))

    const res = await request(app).get('/api/cars/2')

    expect(res.body.images).toEqual([])
    expect(res.body.features).toEqual([])
  })

  it('still shows a car that is under maintenance', async () => {
    findCar.mockResolvedValue(carRow({ car_status: 'Under Maintenance' }))

    const res = await request(app).get('/api/cars/2')

    expect(res.status).toBe(200)
    expect(res.body.carStatus).toBe('Under Maintenance')
  })

  describe('returns 404', () => {
    it('when no car has that id', async () => {
      findCar.mockResolvedValue(null)

      const res = await request(app).get('/api/cars/999')

      expect(res.status).toBe(404)
      expect(res.body).toEqual(NOT_FOUND)
    })

    it.each(['Inactive', 'Retired'])('when the car is %s, with the same message as a missing car', async (status) => {
      findCar.mockResolvedValue(carRow({ car_status: status }))

      const res = await request(app).get('/api/cars/2')

      expect(res.status).toBe(404)
      expect(res.body).toEqual(NOT_FOUND)
    })
  })

  describe('rejects an invalid id with 400, without asking the database', () => {
    it.each(['abc', '0', '-3', '1.5', '2e3x'])('/api/cars/%s', async (id) => {
      const res = await request(app).get(`/api/cars/${id}`)

      expect(res.status).toBe(400)
      expect(res.body.details).toEqual({ id: 'Car id must be a whole number of 1 or more.' })
      expect(findCar).not.toHaveBeenCalled()
    })

    it('/api/cars/99999999999 (larger than the database allows)', async () => {
      const res = await request(app).get('/api/cars/99999999999')

      expect(res.status).toBe(400)
      expect(res.body.details).toEqual({ id: 'Car id is too large.' })
      expect(findCar).not.toHaveBeenCalled()
    })
  })

  it('hides database errors from the client', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    findCar.mockRejectedValue(new Error('connection terminated unexpectedly'))

    const res = await request(app).get('/api/cars/2')

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'Internal server error.' })
    consoleError.mockRestore()
  })

  it('returns 404 for paths under a car that do not exist yet', async () => {
    const res = await request(app).get('/api/cars/2/unknown')

    expect(res.status).toBe(404)
  })
})
