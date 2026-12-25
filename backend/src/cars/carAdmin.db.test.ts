/**
 * Tests for the admin SQL (saving, editing and deleting cars, categories and
 * features) against a real PostgreSQL database.
 *
 * Skipped unless TEST_DATABASE_URL is set. Like carRepository.db.test.ts, they
 * EMPTY the tables of that database, so its name must end in "_test".
 */
import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type * as CarPhotoRepository from './carPhotoRepository.js'
import type * as CarRepository from './carRepository.js'
import type * as CategoryRepository from '../categories/categoryRepository.js'
import type * as FeatureRepository from '../features/featureRepository.js'
import type { CarInput } from './carValidation.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

describe.skipIf(!testDatabaseUrl)('admin SQL against a real database', () => {
  let pool: Pool
  let cars: typeof CarRepository
  let photos: typeof CarPhotoRepository
  let categories: typeof CategoryRepository
  let features: typeof FeatureRepository

  const count = async (sql: string, params: unknown[] = []) => Number((await pool.query(sql, params)).rows[0].count)

  const car = (overrides: Partial<CarInput> = {}): CarInput => ({
    categoryId: 1,
    brand: 'Kia',
    model: 'Rio',
    year: 2024,
    licensePlate: 'T-777',
    color: 'Red',
    description: 'A small city car.',
    dailyPrice: 35,
    weeklyPrice: 200,
    monthlyPrice: 700,
    transmission: 'Automatic',
    fuelType: 'Petrol',
    engineCapacity: '1.4L',
    horsepower: 99,
    fuelConsumption: 5.6,
    seats: 5,
    doors: 5,
    mileagePolicy: 'Unlimited mileage',
    carStatus: 'Active',
    featureIds: [1, 2],
    images: [
      { imageUrl: 'rio-front.jpg', imageType: 'Exterior', isPrimary: true },
      { imageUrl: 'rio-seats.jpg', imageType: 'Interior', isPrimary: false },
    ],
    ...overrides,
  })

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`TEST_DATABASE_URL points to "${databaseName}". These tests delete data, so its name must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('../db/database.js'))
    cars = await import('./carRepository.js')
    photos = await import('./carPhotoRepository.js')
    categories = await import('../categories/categoryRepository.js')
    features = await import('../features/featureRepository.js')
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE maintenance, booking_items, bookings, users, car_images, car_features, cars, categories, features RESTART IDENTITY CASCADE',
    )
    await pool.query(`
      INSERT INTO categories (name) VALUES ('Economy'), ('SUV');
      INSERT INTO features (name) VALUES ('GPS'), ('Bluetooth'), ('ABS');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  describe('cars', () => {
    it('saves a new car with its photos and features', async () => {
      const id = await cars.insertCar(car())
      const saved = await cars.findCarById(id)

      expect(saved).toMatchObject({ brand: 'Kia', model: 'Rio', license_plate: 'T-777', category_name: 'Economy', daily_price: '35.00' })
      expect(saved!.images.map((image) => [image.imageUrl, image.isPrimary])).toEqual([
        ['rio-front.jpg', true],
        ['rio-seats.jpg', false],
      ])
      expect(saved!.features.map((feature) => feature.name)).toEqual(['Bluetooth', 'GPS'])
    })

    it('saves nothing at all when part of the car fails (all or nothing)', async () => {
      await expect(cars.insertCar(car({ featureIds: [1, 999] }))).rejects.toMatchObject({ code: '23503' })

      expect(await count('SELECT COUNT(*) FROM cars')).toBe(0)
      expect(await count('SELECT COUNT(*) FROM car_images')).toBe(0)
    })

    it('refuses a second car with the same license plate', async () => {
      await cars.insertCar(car())

      await expect(cars.insertCar(car())).rejects.toMatchObject({ code: '23505', constraint: 'cars_license_plate_key' })
      expect(await count('SELECT COUNT(*) FROM cars')).toBe(1)
    })

    it('updates a car and replaces its photos and features', async () => {
      const id = await cars.insertCar(car())

      const updated = await cars.updateCarById(
        id,
        car({
          dailyPrice: 39,
          carStatus: 'Retired',
          featureIds: [3],
          images: [{ imageUrl: 'rio-new.jpg', imageType: 'Exterior', isPrimary: true }],
        }),
      )
      const saved = await cars.findCarById(id)

      expect(updated).toBe(true)
      expect(saved).toMatchObject({ daily_price: '39.00', car_status: 'Retired' })
      expect(saved!.images.map((image) => image.imageUrl)).toEqual(['rio-new.jpg'])
      expect(saved!.features.map((feature) => feature.name)).toEqual(['ABS'])
    })

    it('keeps the old version when an update fails', async () => {
      const id = await cars.insertCar(car())

      await expect(cars.updateCarById(id, car({ dailyPrice: 99, featureIds: [999] }))).rejects.toMatchObject({ code: '23503' })
      const saved = await cars.findCarById(id)

      expect(saved!.daily_price).toBe('35.00')
      expect(saved!.images).toHaveLength(2)
      expect(saved!.features).toHaveLength(2)
    })

    it('reports a missing car when updating', async () => {
      expect(await cars.updateCarById(999, car())).toBe(false)
    })

    it('deletes a car with its photos, features and maintenance records', async () => {
      const id = await cars.insertCar(car())
      await pool.query(
        "INSERT INTO maintenance (car_id, start_date, end_date, maintenance_status) VALUES ($1, NOW(), NOW() + INTERVAL '1 day', 'Scheduled')",
        [id],
      )

      expect(await cars.deleteCarById(id)).toBe(true)
      for (const table of ['cars WHERE id', 'car_images WHERE car_id', 'car_features WHERE car_id', 'maintenance WHERE car_id']) {
        expect(await count(`SELECT COUNT(*) FROM ${table} = $1`, [id])).toBe(0)
      }
      expect(await cars.deleteCarById(id)).toBe(false)
    })

    it('saves an uploaded photo and gives the same photo back', async () => {
      const photo = { image: Buffer.from('a car photo'), mimeType: 'image/jpeg' }

      const photoId = await photos.insertCarPhoto(photo)

      expect(await photos.findCarPhotoById(photoId)).toEqual(photo)
    })

    it('deletes old uploaded photos that no car uses anymore', async () => {
      const photo = { image: Buffer.from('a car photo'), mimeType: 'image/jpeg' }
      const usedPhotoId = await photos.insertCarPhoto(photo)
      const unusedPhotoId = await photos.insertCarPhoto(photo)
      await pool.query("UPDATE uploaded_car_photos SET created_at = NOW() - INTERVAL '2 days'")
      const newPhotoId = await photos.insertCarPhoto(photo)

      const images = [{ imageUrl: `/api/cars/photos/${usedPhotoId}`, imageType: 'Exterior' as const, isPrimary: true }]
      const carId = await cars.insertCar(car({ images }))
      await cars.updateCarById(carId, car({ images }))

      expect(await photos.findCarPhotoById(usedPhotoId)).not.toBeNull()
      expect(await photos.findCarPhotoById(newPhotoId)).not.toBeNull()
      expect(await photos.findCarPhotoById(unusedPhotoId)).toBeNull()

      await cars.deleteCarById(carId)
      expect(await photos.findCarPhotoById(usedPhotoId)).toBeNull()
    })

    it('knows when a car has bookings, and the database refuses to delete it', async () => {
      const id = await cars.insertCar(car())
      expect(await cars.carHasBookings(id)).toBe(false)

      await pool.query(`
        INSERT INTO users (id, full_name, role, account_status) VALUES (1, 'T', 'Customer', 'Active');
        INSERT INTO bookings (id, user_id) VALUES (1, 1);
      `)
      await pool.query(
        "INSERT INTO booking_items (booking_id, car_id, start_date, end_date, daily_price_snapshot) VALUES (1, $1, NOW(), NOW() + INTERVAL '2 days', 35)",
        [id],
      )

      expect(await cars.carHasBookings(id)).toBe(true)
      await expect(cars.deleteCarById(id)).rejects.toMatchObject({ code: '23503' })
      expect(await count('SELECT COUNT(*) FROM cars WHERE id = $1', [id])).toBe(1)
    })

    it('counts which category and feature ids exist', async () => {
      expect(await cars.countExisting('categories', [1, 2, 999])).toBe(2)
      expect(await cars.countExisting('features', [3])).toBe(1)
      expect(await cars.countExisting('features', [])).toBe(0)
    })

    it('lists cars of every status for admins, and searches license plates', async () => {
      await cars.insertCar(car())
      await cars.insertCar(car({ licensePlate: 'R-1', brand: 'Fiat', model: 'Uno', carStatus: 'Retired' }))

      const everyStatus = await cars.findCarsByStatus({ status: null, sort: 'name', limit: 9, offset: 0 })
      const byPlate = await cars.findCarsByStatus({ status: null, filters: { search: 'r-1' }, searchPlates: true, sort: 'name', limit: 9, offset: 0 })
      const customerSearch = await cars.findCarsByStatus({ status: 'Active', filters: { search: 'r-1' }, sort: 'name', limit: 9, offset: 0 })

      expect(everyStatus.total).toBe(2)
      expect(byPlate.rows.map((row) => row.model)).toEqual(['Uno'])
      expect(customerSearch.total).toBe(0)
    })
  })

  describe('categories', () => {
    it('creates, finds by name ignoring capitals, renames and lists', async () => {
      const van = await categories.insertCategory({ name: 'Van', description: null })

      expect(await categories.findCategoryByName('VAN')).toEqual(van)
      expect(await categories.updateCategoryById(van.id, { name: 'Minivan', description: 'Big' })).toEqual({
        id: van.id,
        name: 'Minivan',
        description: 'Big',
      })
      expect((await categories.findAllCategories()).map((category) => category.name)).toEqual(['Economy', 'Minivan', 'SUV'])
    })

    it('knows when cars use a category, and the database refuses to delete it', async () => {
      await cars.insertCar(car({ categoryId: 2 }))

      expect(await categories.isCategoryUsedByCars(2)).toBe(true)
      expect(await categories.isCategoryUsedByCars(1)).toBe(false)
      await expect(categories.deleteCategoryById(2)).rejects.toMatchObject({ code: '23503' })
    })

    it('deletes an unused category, and reports a missing one', async () => {
      expect(await categories.deleteCategoryById(1)).toBe(true)
      expect(await categories.deleteCategoryById(1)).toBe(false)
      expect(await categories.updateCategoryById(999, { name: 'X', description: null })).toBeNull()
    })
  })

  describe('features', () => {
    it('deleting a feature also removes it from every car, and nothing else', async () => {
      const id = await cars.insertCar(car({ featureIds: [1, 2] }))

      expect(await features.deleteFeatureById(1)).toBe(true)

      expect((await cars.findCarById(id))!.features.map((feature) => feature.name)).toEqual(['Bluetooth'])
      expect(await count('SELECT COUNT(*) FROM features')).toBe(2)
      expect(await features.deleteFeatureById(1)).toBe(false)
    })

    it('refuses a duplicate name in the database itself', async () => {
      await expect(features.insertFeature({ name: 'GPS', description: null })).rejects.toMatchObject({ code: '23505' })
    })
  })
})
