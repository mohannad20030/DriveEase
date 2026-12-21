/**
 * Tests for the search and filter parameters of GET /api/cars, without a database.
 *
 * The repository is replaced with a fake, so these tests check that each
 * parameter is validated and handed to the database layer correctly.
 */
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./carRepository.js', () => ({ findCarsByStatus: vi.fn(), findCarById: vi.fn() }))

import { app } from '../app.js'
import { findCarsByStatus } from './carRepository.js'

const findCars = vi.mocked(findCarsByStatus)

/** Calls GET /api/cars with the given query and returns the filters the database was asked for. */
async function filtersSentFor(query: string) {
  const res = await request(app).get(`/api/cars?${query}`)
  expect(res.status).toBe(200)
  return findCars.mock.calls[0][0].filters
}

beforeEach(() => {
  findCars.mockReset()
  findCars.mockResolvedValue({ rows: [], total: 0 })
})

describe('GET /api/cars search and filters', () => {
  it('sends no filters when none are given', async () => {
    expect(await filtersSentFor('')).toEqual({})
  })

  describe('search', () => {
    it('is passed on as typed', async () => {
      expect(await filtersSentFor('search=bmw')).toEqual({ search: 'bmw' })
    })

    it('has spaces around it removed', async () => {
      expect(await filtersSentFor('search=%20%20BMW%20M4%20%20')).toEqual({ search: 'BMW M4' })
    })

    it('is ignored when it is only spaces', async () => {
      expect(await filtersSentFor('search=%20%20%20')).toEqual({})
    })

    it('keeps special characters, which the database treats as plain text', async () => {
      expect(await filtersSentFor("search=100%25_x'%20OR%20'1'%3D'1")).toEqual({ search: "100%_x' OR '1'='1" })
    })
  })

  it('turns each filter from URL text into the right type', async () => {
    const filters = await filtersSentFor(
      'categoryId=2&transmission=Manual&fuelType=Diesel&minSeats=5&minPrice=40.5&maxPrice=100',
    )

    expect(filters).toEqual({
      categoryId: 2,
      transmission: 'Manual',
      fuelType: 'Diesel',
      minSeats: 5,
      minPrice: 40.5,
      maxPrice: 100,
    })
  })

  it.each(['Petrol', 'Diesel', 'Hybrid', 'Electric'])('accepts fuelType=%s', async (fuelType) => {
    expect(await filtersSentFor(`fuelType=${fuelType}`)).toEqual({ fuelType })
  })

  it('accepts the same min and max price', async () => {
    expect(await filtersSentFor('minPrice=70&maxPrice=70')).toEqual({ minPrice: 70, maxPrice: 70 })
  })

  describe('featureIds', () => {
    it('reads a comma-separated list', async () => {
      expect(await filtersSentFor('featureIds=1,3')).toEqual({ featureIds: [1, 3] })
    })

    it('reads the parameter given several times', async () => {
      expect(await filtersSentFor('featureIds=1&featureIds=3')).toEqual({ featureIds: [1, 3] })
    })

    it('removes duplicates and empty entries', async () => {
      expect(await filtersSentFor('featureIds=3,,1,3')).toEqual({ featureIds: [3, 1] })
    })
  })

  it('combines search, filters, sorting and paging in one request', async () => {
    await request(app).get('/api/cars?search=toyota&fuelType=Hybrid&maxPrice=100&featureIds=1&sort=price-asc&page=2&limit=5')

    expect(findCars).toHaveBeenCalledWith({
      status: 'Active',
      filters: { search: 'toyota', fuelType: 'Hybrid', maxPrice: 100, featureIds: [1] },
      sort: 'price-asc',
      limit: 5,
      offset: 5,
    })
  })

  it('counts pages from the filtered total', async () => {
    findCars.mockResolvedValue({ rows: [], total: 4 })

    const res = await request(app).get('/api/cars?fuelType=Electric&limit=3')

    expect(res.body).toMatchObject({ total: 4, totalPages: 2 })
  })

  it('never lets a filter choose the car status', async () => {
    await request(app).get('/api/cars?status=Retired&car_status=Retired&fuelType=Petrol')

    expect(findCars).toHaveBeenCalledWith(expect.objectContaining({ status: 'Active', filters: { fuelType: 'Petrol' } }))
  })

  describe('rejects invalid values with 400 and a message for the field', () => {
    it.each([
      ['search=a&search=b', 'search', 'Search must be text.'],
      [`search=${'x'.repeat(101)}`, 'search', 'Search can be at most 100 characters.'],
      ['categoryId=abc', 'categoryId', 'Category id must be a whole number of 1 or more.'],
      ['categoryId=0', 'categoryId', 'Category id must be a whole number of 1 or more.'],
      ['transmission=automatic', 'transmission', 'Transmission must be one of: Automatic, Manual.'],
      ['fuelType=Gas', 'fuelType', 'Fuel type must be one of: Petrol, Diesel, Hybrid, Electric.'],
      ['minSeats=0', 'minSeats', 'Minimum seats must be a whole number from 1 to 20.'],
      ['minSeats=2.5', 'minSeats', 'Minimum seats must be a whole number from 1 to 20.'],
      ['minSeats=21', 'minSeats', 'Minimum seats must be a whole number from 1 to 20.'],
      ['minPrice=-1', 'minPrice', 'Minimum price must be a number of 0 or more.'],
      ['maxPrice=cheap', 'maxPrice', 'Maximum price must be a number of 0 or more.'],
      ['maxPrice=1000001', 'maxPrice', 'Maximum price can be at most 1000000.'],
      ['minPrice=300&maxPrice=100', 'maxPrice', 'Maximum price must be at least the minimum price.'],
      ['featureIds=1,x', 'featureIds', 'Feature ids must be whole numbers of 1 or more, separated by commas.'],
      ['featureIds=0', 'featureIds', 'Feature ids must be whole numbers of 1 or more, separated by commas.'],
      ['featureIds=1.5', 'featureIds', 'Feature ids must be whole numbers of 1 or more, separated by commas.'],
      [
        `featureIds=${Array.from({ length: 21 }, (_, i) => i + 1).join(',')}`,
        'featureIds',
        'Choose at most 20 features.',
      ],
    ])('?%s', async (query, field, message) => {
      const res = await request(app).get(`/api/cars?${query}`)

      expect(res.status).toBe(400)
      expect(res.body.details).toEqual({ [field]: message })
      expect(findCars).not.toHaveBeenCalled()
    })

    it('reports every invalid filter at once', async () => {
      const res = await request(app).get('/api/cars?transmission=x&fuelType=y&minSeats=0')

      expect(res.status).toBe(400)
      expect(Object.keys(res.body.details).sort()).toEqual(['fuelType', 'minSeats', 'transmission'])
    })
  })
})
