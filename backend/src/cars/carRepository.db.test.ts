/**
 * Tests for the SQL in carRepository.ts, against a real PostgreSQL database.
 *
 * They are skipped unless TEST_DATABASE_URL is set (in .env or the terminal).
 * They EMPTY the car tables of that database before running, so it must be a
 * separate test database: they refuse to run if its name doesn't end in "_test".
 */
import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { CarRow, findCarById as FindCarById, findCarsByStatus as FindCarsByStatus } from './carRepository.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

describe.skipIf(!testDatabaseUrl)('carRepository against a real database', () => {
  let pool: Pool
  let findCarsByStatus: typeof FindCarsByStatus
  let findCarById: typeof FindCarById

  const find = (overrides: Partial<Parameters<typeof FindCarsByStatus>[0]> = {}) =>
    findCarsByStatus({ status: 'Active', sort: 'newest', limit: 9, offset: 0, ...overrides })
  const names = (rows: CarRow[]) => rows.map((row) => `${row.brand} ${row.model}`)

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(
        `TEST_DATABASE_URL points to "${databaseName}". These tests delete car data, so the ` +
          'database name must end in "_test" (for example driveease_test).',
      )
    }

    // database.ts reads DATABASE_URL when it is first imported, so set it first.
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    ;({ findCarsByStatus, findCarById } = await import('./carRepository.js'))

    // Create any missing tables, then start from empty car tables.
    const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8')
    await pool.query(schema)
    await pool.query('TRUNCATE car_images, car_features, cars, categories, features RESTART IDENTITY CASCADE')

    await pool.query(`
      INSERT INTO categories (id, name) VALUES (1, 'SUV'), (2, 'Economy');
      INSERT INTO features (id, name) VALUES (1, 'GPS'), (2, 'Airbags'), (3, 'Bluetooth');

      INSERT INTO cars (id, category_id, brand, model, year, license_plate, description, daily_price,
                        weekly_price, monthly_price, transmission, fuel_type, seats, doors, car_status)
      VALUES
        (1, 1,    'Toyota',      'RAV4',    2024, 'T-0001', 'x',   70,  420, 1500, 'Automatic', 'Hybrid', 5, 5, 'Active'),
        (2, 2,    'Kia',         'Picanto', 2023, 'T-0002', 'x',   30, NULL, NULL, 'Manual',    'Petrol', 5, 5, 'Active'),
        (3, NULL, 'BMW',         'X5',      2025, 'T-0003', 'x',  150,  900, 3300, 'Automatic', 'Diesel', 7, 5, 'Active'),
        (4, 1,    'Lamborghini', 'Urus',    2022, 'T-0004', 'x', 1100, NULL, NULL, 'Automatic', 'Petrol', 5, 5, 'Under Maintenance'),
        (5, 2,    'Fiat',        'Uno',     2010, 'T-0005', 'x',   20, NULL, NULL, 'Manual',    'Petrol', 5, 3, 'Inactive');

      -- RAV4: the second image is the main one, plus an interior and an untyped image.
      -- Picanto: no main image marked. X5: no images.
      INSERT INTO car_images (id, car_id, image_url, image_type, is_primary) VALUES
        (1, 1, 'rav4-side.jpg',     'Exterior', false),
        (2, 1, 'rav4-front.jpg',    'Exterior', true),
        (3, 2, 'picanto-a.jpg',     'Exterior', false),
        (4, 2, 'picanto-b.jpg',     'Interior', false),
        (5, 4, 'urus.jpg',          'Exterior', true),
        (6, 1, 'rav4-seats.jpg',    'Interior', false),
        (7, 1, 'rav4-untyped.jpg',  NULL,       false);

      INSERT INTO car_features (car_id, feature_id) VALUES (1, 1), (1, 2), (1, 3), (2, 3);
    `)
  })

  afterAll(async () => {
    await pool?.query('TRUNCATE cars RESTART IDENTITY CASCADE')
    await pool?.end()
  })

  it('lists only Active cars and counts only them', async () => {
    const { rows, total } = await find()

    expect(total).toBe(3)
    expect(names(rows).sort()).toEqual(['BMW X5', 'Kia Picanto', 'Toyota RAV4'])
  })

  it('can list cars with another status', async () => {
    const { rows, total } = await find({ status: 'Under Maintenance' })

    expect(total).toBe(1)
    expect(names(rows)).toEqual(['Lamborghini Urus'])
  })

  it.each([
    ['newest', ['BMW X5', 'Toyota RAV4', 'Kia Picanto']],
    ['price-asc', ['Kia Picanto', 'Toyota RAV4', 'BMW X5']],
    ['price-desc', ['BMW X5', 'Toyota RAV4', 'Kia Picanto']],
    ['name', ['BMW X5', 'Kia Picanto', 'Toyota RAV4']],
  ] as const)('sorts by %s', async (sort, expected) => {
    const { rows } = await find({ sort })

    expect(names(rows)).toEqual(expected)
  })

  it('returns one page at a time and still counts every car', async () => {
    const firstPage = await find({ limit: 2, offset: 0 })
    const secondPage = await find({ limit: 2, offset: 2 })

    expect(names(firstPage.rows)).toEqual(['BMW X5', 'Toyota RAV4'])
    expect(names(secondPage.rows)).toEqual(['Kia Picanto'])
    expect(firstPage.total).toBe(3)
    expect(secondPage.total).toBe(3)
  })

  it('returns no cars, with the right total, for a page past the end', async () => {
    const { rows, total } = await find({ offset: 9 })

    expect(rows).toEqual([])
    expect(total).toBe(3)
  })

  it('gives each car only its main image', async () => {
    const { rows } = await find()
    const rav4 = rows.find((row) => row.model === 'RAV4')!

    expect(rav4.images).toEqual([
      { id: 2, carId: 1, imageUrl: 'rav4-front.jpg', imageType: 'Exterior', isPrimary: true },
    ])
  })

  it('falls back to the first image when none is marked as main', async () => {
    const { rows } = await find()
    const picanto = rows.find((row) => row.model === 'Picanto')!

    expect(picanto.images.map((image) => image.id)).toEqual([3])
  })

  it('returns an empty image list for a car without images', async () => {
    const { rows } = await find()

    expect(rows.find((row) => row.model === 'X5')!.images).toEqual([])
  })

  it("lists each car's features in alphabetical order", async () => {
    const { rows } = await find()

    expect(rows.find((row) => row.model === 'RAV4')!.features.map((feature) => feature.name)).toEqual([
      'Airbags',
      'Bluetooth',
      'GPS',
    ])
    expect(rows.find((row) => row.model === 'X5')!.features).toEqual([])
  })

  it('includes the category name, or null when the car has no category', async () => {
    const { rows } = await find()

    expect(rows.find((row) => row.model === 'RAV4')!.category_name).toBe('SUV')
    expect(rows.find((row) => row.model === 'X5')!.category_name).toBeNull()
  })

  describe('findCarById', () => {
    it('returns the car with its prices and category', async () => {
      const car = await findCarById(1)

      expect(car).toMatchObject({
        id: 1,
        brand: 'Toyota',
        model: 'RAV4',
        category_name: 'SUV',
        daily_price: '70.00',
        weekly_price: '420.00',
        monthly_price: '1500.00',
      })
    })

    it('returns every image: main first, then exterior, then interior, then untyped', async () => {
      const car = await findCarById(1)

      expect(car!.images.map((image) => image.imageUrl)).toEqual([
        'rav4-front.jpg',
        'rav4-side.jpg',
        'rav4-seats.jpg',
        'rav4-untyped.jpg',
      ])
      expect(car!.images[0]).toEqual({
        id: 2,
        carId: 1,
        imageUrl: 'rav4-front.jpg',
        imageType: 'Exterior',
        isPrimary: true,
      })
    })

    it('puts exterior images before interior ones when none is marked main', async () => {
      const car = await findCarById(2)

      expect(car!.images.map((image) => image.imageType)).toEqual(['Exterior', 'Interior'])
    })

    it("returns all the car's features in alphabetical order", async () => {
      const car = await findCarById(1)

      expect(car!.features.map((feature) => feature.name)).toEqual(['Airbags', 'Bluetooth', 'GPS'])
    })

    it('returns empty lists and a null category for a car without them', async () => {
      const car = await findCarById(3)

      expect(car!.images).toEqual([])
      expect(car!.features).toEqual([])
      expect(car!.category_name).toBeNull()
    })

    it('finds cars of any status (the service decides who may see them)', async () => {
      expect((await findCarById(4))!.car_status).toBe('Under Maintenance')
      expect((await findCarById(5))!.car_status).toBe('Inactive')
    })

    it('returns null when no car has that id', async () => {
      expect(await findCarById(999)).toBeNull()
    })
  })

  describe('search and filters', () => {
    const search = async (filters: Parameters<typeof FindCarsByStatus>[0]['filters']) =>
      names((await find({ filters, sort: 'name' })).rows)

    it('finds text anywhere in the name, ignoring capital letters', async () => {
      expect(await search({ search: 'bmw' })).toEqual(['BMW X5'])
      expect(await search({ search: 'AV' })).toEqual(['Toyota RAV4'])
      expect(await search({ search: 'tOyOtA' })).toEqual(['Toyota RAV4'])
    })

    it('searches brand and model together', async () => {
      expect(await search({ search: 'toyota rav' })).toEqual(['Toyota RAV4'])
      expect(await search({ search: 'a p' })).toEqual(['Kia Picanto'])
    })

    it('finds nothing for text that is in no Active car', async () => {
      expect(await search({ search: 'ferrari' })).toEqual([])
      expect(await search({ search: 'urus' })).toEqual([]) // only on a car under maintenance
    })

    it('treats % and _ as plain characters, not wildcards', async () => {
      expect(await search({ search: '%' })).toEqual([])
      expect(await search({ search: '_' })).toEqual([])
      expect(await search({ search: 'R_V4' })).toEqual([])
    })

    it('treats an SQL injection attempt as plain text', async () => {
      expect(await search({ search: "x' OR '1'='1" })).toEqual([])

      const { total } = await find()
      expect(total).toBe(3) // the table is still intact
    })

    it.each([
      ['categoryId', { categoryId: 1 }, ['Toyota RAV4']],
      ['transmission', { transmission: 'Manual' }, ['Kia Picanto']],
      ['fuelType', { fuelType: 'Diesel' }, ['BMW X5']],
      ['minSeats', { minSeats: 6 }, ['BMW X5']],
      ['minPrice', { minPrice: 70 }, ['BMW X5', 'Toyota RAV4']],
      ['maxPrice', { maxPrice: 70 }, ['Kia Picanto', 'Toyota RAV4']],
      ['an exact price range', { minPrice: 70, maxPrice: 70 }, ['Toyota RAV4']],
    ])('filters by %s', async (_name, filters, expected) => {
      expect(await search(filters)).toEqual(expected)
    })

    it('needs a car to have every chosen feature', async () => {
      expect(await search({ featureIds: [3] })).toEqual(['Kia Picanto', 'Toyota RAV4']) // Bluetooth
      expect(await search({ featureIds: [1, 3] })).toEqual(['Toyota RAV4']) // GPS and Bluetooth
      expect(await search({ featureIds: [1, 2, 3] })).toEqual(['Toyota RAV4'])
    })

    it('finds nothing when no car has every chosen feature', async () => {
      expect(await search({ featureIds: [1, 999] })).toEqual([])
    })

    it('combines search and filters (all must match)', async () => {
      expect(await search({ search: 'o', transmission: 'Automatic', maxPrice: 100 })).toEqual(['Toyota RAV4'])
      expect(await search({ fuelType: 'Petrol', minSeats: 5, maxPrice: 50, featureIds: [3] })).toEqual(['Kia Picanto'])
      expect(await search({ search: 'bmw', fuelType: 'Petrol' })).toEqual([])
    })

    it('counts only the cars that match the filters, across pages', async () => {
      const firstPage = await find({ filters: { transmission: 'Automatic' }, sort: 'price-asc', limit: 1, offset: 0 })
      const secondPage = await find({ filters: { transmission: 'Automatic' }, sort: 'price-asc', limit: 1, offset: 1 })

      expect(firstPage.total).toBe(2)
      expect(names(firstPage.rows)).toEqual(['Toyota RAV4'])
      expect(names(secondPage.rows)).toEqual(['BMW X5'])
    })

    it('keeps the main image and features for filtered cars', async () => {
      const { rows } = await find({ filters: { search: 'rav4' } })

      expect(rows[0].images.map((image) => image.imageUrl)).toEqual(['rav4-front.jpg'])
      expect(rows[0].features.map((feature) => feature.name)).toEqual(['Airbags', 'Bluetooth', 'GPS'])
    })
  })
})
