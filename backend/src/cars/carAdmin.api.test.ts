/**
 * Tests for the admin side of /api/cars without a database: the admin lock,
 * creating, editing and deleting cars, admin-only views, and photo upload.
 */
import { existsSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Uploads go to a throwaway folder with a 1 MB limit. vi.hoisted runs before the
// imports below, which is needed because the app reads these settings when it loads.
const uploadDir = vi.hoisted(() => {
  const dir = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'driveease-uploads-'))
  process.env.UPLOAD_DIR = dir
  process.env.MAX_UPLOAD_SIZE_MB = '1'
  return dir as string
})

vi.mock('../auth/authRepository.js', () => ({
  findAuthUserById: vi.fn(),
  findPublicUserById: vi.fn(),
  createCustomerWithProfile: vi.fn(),
  createPasswordResetToken: vi.fn(),
  consumeResetTokenAndUpdatePassword: vi.fn(),
}))

vi.mock('./carRepository.js', () => ({
  findCarsByStatus: vi.fn(),
  findCarById: vi.fn(),
  countExisting: vi.fn(),
  insertCar: vi.fn(),
  updateCarById: vi.fn(),
  carHasBookings: vi.fn(),
  deleteCarById: vi.fn(),
}))

import { app } from '../app.js'
import * as repository from './carRepository.js'
import type { CarRow } from './carRepository.js'
import * as authRepository from '../auth/authRepository.js'
import { findTestUser, loginTokenFor, TEST_ADMIN, TEST_CUSTOMER, TEST_JWT_SECRET } from '../auth/testUtils.js'

const repo = vi.mocked(repository)
process.env.JWT_SECRET = TEST_JWT_SECRET
const authRepo = vi.mocked(authRepository)
const asAdmin = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_ADMIN)}`)
const asCustomer = () => request.agent(app).set('Authorization', `Bearer ${loginTokenFor(TEST_CUSTOMER)}`)

/** A valid car as the admin form sends it. */
const validCar = () => ({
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
  featureIds: [2, 3],
  images: [
    { imageUrl: 'https://example.com/rio-front.jpg', imageType: 'Exterior', isPrimary: true },
    { imageUrl: 'https://example.com/rio-seats.jpg', imageType: 'Interior', isPrimary: false },
  ],
})

/** What the database returns for a saved car. */
function savedRow(overrides: Partial<CarRow> = {}): CarRow {
  return {
    id: 18,
    category_id: 1,
    category_name: 'Economy',
    brand: 'Kia',
    model: 'Rio',
    year: 2024,
    license_plate: 'T-777',
    color: 'Red',
    description: 'A small city car.',
    daily_price: '35.00',
    weekly_price: '200.00',
    monthly_price: '700.00',
    transmission: 'Automatic',
    fuel_type: 'Petrol',
    engine_capacity: '1.4L',
    horsepower: 99,
    fuel_consumption: '5.6',
    seats: 5,
    doors: 5,
    mileage_policy: 'Unlimited mileage',
    car_status: 'Active',
    created_at: new Date('2026-12-20T10:00:00.000Z'),
    images: [],
    features: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  authRepo.findAuthUserById.mockImplementation(findTestUser)
  repo.findCarsByStatus.mockResolvedValue({ rows: [], total: 0 })
  repo.findCarById.mockResolvedValue(savedRow())
  repo.countExisting.mockImplementation(async (_table, ids) => ids.length)
  repo.insertCar.mockResolvedValue(18)
  repo.updateCarById.mockResolvedValue(true)
  repo.carHasBookings.mockResolvedValue(false)
  repo.deleteCarById.mockResolvedValue(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

afterAll(() => {
  rmSync(uploadDir, { recursive: true, force: true })
})

/** The CarInput the service handed to the database. */
const savedInput = () => repo.insertCar.mock.calls[0][0]

describe('admin lock on /api/cars', () => {
  it.each([
    ['POST', '/api/cars'],
    ['PUT', '/api/cars/1'],
    ['DELETE', '/api/cars/1'],
    ['POST', '/api/cars/images'],
  ])('%s %s answers 401 when nobody is logged in as admin', async (method, url) => {
    const res = await request(app)[method.toLowerCase() as 'post' | 'put' | 'delete'](url).send(validCar())

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'Please log in to continue.' })
    expect(repo.insertCar).not.toHaveBeenCalled()
    expect(repo.updateCarById).not.toHaveBeenCalled()
    expect(repo.deleteCarById).not.toHaveBeenCalled()
    expect(readdirSync(uploadDir).flatMap((dir) => readdirSync(path.join(uploadDir, dir)))).toEqual([])
  })

  it('shows customers only Active cars, whatever status they ask for', async () => {
    await request(app).get('/api/cars?status=Retired')

    expect(repo.findCarsByStatus).toHaveBeenCalledWith(expect.objectContaining({ status: 'Active' }))
  })

  it('hides a Retired car from customers (404)', async () => {
    repo.findCarById.mockResolvedValue(savedRow({ car_status: 'Retired' }))

    expect((await request(app).get('/api/cars/18')).status).toBe(404)
  })
})

describe('real login on /api/cars', () => {
  it.each([
    ['POST', '/api/cars'],
    ['PUT', '/api/cars/1'],
    ['DELETE', '/api/cars/1'],
    ['POST', '/api/cars/images'],
  ])('%s %s refuses a logged-in customer (403)', async (method, url) => {
    const res = await asCustomer()[method.toLowerCase() as 'post' | 'put' | 'delete'](url).send(validCar())

    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: "You don't have permission to do this." })
    expect(repo.insertCar).not.toHaveBeenCalled()
    expect(repo.updateCarById).not.toHaveBeenCalled()
    expect(repo.deleteCarById).not.toHaveBeenCalled()
  })

  it('refuses an expired admin token (401)', async () => {
    const expiredToken = jwt.sign({ sub: '1', role: 'Admin' }, TEST_JWT_SECRET, { algorithm: 'HS256', expiresIn: -10 })

    const res = await request(app).post('/api/cars').set('Authorization', `Bearer ${expiredToken}`).send(validCar())

    expect(res.status).toBe(401)
  })

  it('shows a logged-in customer only Active cars', async () => {
    await asCustomer().get('/api/cars?status=Retired')

    expect(repo.findCarsByStatus).toHaveBeenCalledWith(expect.objectContaining({ status: 'Active' }))
  })

  it('treats a visitor with an expired token as a normal visitor, not an error', async () => {
    const expiredToken = jwt.sign({ sub: '1', role: 'Admin' }, TEST_JWT_SECRET, { algorithm: 'HS256', expiresIn: -10 })

    const res = await request(app).get('/api/cars').set('Authorization', `Bearer ${expiredToken}`)

    expect(res.status).toBe(200)
    expect(repo.findCarsByStatus).toHaveBeenCalledWith(expect.objectContaining({ status: 'Active' }))
  })

  it('hides a Retired car from a logged-in customer (404)', async () => {
    repo.findCarById.mockResolvedValue(savedRow({ car_status: 'Retired' }))

    expect((await asCustomer().get('/api/cars/18')).status).toBe(404)
  })

  it('lets anyone check availability without logging in', async () => {
    expect((await request(app).get('/api/cars/18/availability?startDate=2027-01-10T08:00:00.000Z&endDate=2027-01-12T08:00:00.000Z')).status).not.toBe(401)
  })
})

describe('admin views of /api/cars', () => {
  it('lists cars of every status by default', async () => {
    await asAdmin().get('/api/cars')

    expect(repo.findCarsByStatus).toHaveBeenCalledWith(expect.objectContaining({ status: null, searchPlates: true }))
  })

  it.each(['Active', 'Inactive', 'Under Maintenance', 'Retired'])('can list only %s cars', async (status) => {
    await asAdmin().get(`/api/cars?status=${encodeURIComponent(status)}`)

    expect(repo.findCarsByStatus).toHaveBeenCalledWith(expect.objectContaining({ status }))
  })

  it('rejects an unknown status with 400', async () => {
    const res = await asAdmin().get('/api/cars?status=Sold')

    expect(res.status).toBe(400)
    expect(res.body.details).toHaveProperty('status')
  })

  it('can open a Retired car', async () => {
    repo.findCarById.mockResolvedValue(savedRow({ car_status: 'Retired' }))

    const res = await asAdmin().get('/api/cars/18')

    expect(res.status).toBe(200)
    expect(res.body.carStatus).toBe('Retired')
  })

  it('still gets 404 for a car that does not exist', async () => {
    repo.findCarById.mockResolvedValue(null)

    expect((await asAdmin().get('/api/cars/999')).status).toBe(404)
  })
})

describe('POST /api/cars (admin)', () => {
  it('creates a car and returns it with 201', async () => {
    const res = await asAdmin().post('/api/cars').send(validCar())

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ id: 18, brand: 'Kia', model: 'Rio', dailyPrice: 35 })
    expect(repo.findCarById).toHaveBeenCalledWith(18)
  })

  it('trims text, removes duplicate features and stores empty optional text as null', async () => {
    await asAdmin()
      .post('/api/cars')
      .send({ ...validCar(), brand: '  Kia ', color: '   ', mileagePolicy: '', featureIds: [3, 2, 3] })

    expect(savedInput()).toMatchObject({ brand: 'Kia', color: null, mileagePolicy: null, featureIds: [3, 2] })
  })

  it('fills in the defaults for fields that were left out', async () => {
    const { weeklyPrice, monthlyPrice, horsepower, fuelConsumption, carStatus, featureIds, categoryId, ...rest } = validCar()
    void [weeklyPrice, monthlyPrice, horsepower, fuelConsumption, carStatus, featureIds, categoryId]

    const res = await asAdmin().post('/api/cars').send(rest)

    expect(res.status).toBe(201)
    expect(savedInput()).toMatchObject({
      categoryId: null,
      weeklyPrice: null,
      monthlyPrice: null,
      horsepower: null,
      fuelConsumption: null,
      carStatus: 'Active',
      featureIds: [],
    })
  })

  it('makes the first photo the main one when none is marked', async () => {
    const car = validCar()
    car.images = car.images.map((image) => ({ ...image, isPrimary: false }))

    await asAdmin().post('/api/cars').send(car)

    expect(savedInput().images.map((image) => image.isPrimary)).toEqual([true, false])
  })

  it('accepts a photo uploaded to this server (/uploads/...)', async () => {
    const car = validCar()
    car.images = [{ imageUrl: '/uploads/cars/abc.jpg', imageType: 'Exterior', isPrimary: true }]

    expect((await asAdmin().post('/api/cars').send(car)).status).toBe(201)
  })

  it.each([
    ['brand', { brand: '' }, 'Brand is required.'],
    ['model', { model: '   ' }, 'Model is required.'],
    ['year', { year: 1900 }, `Year must be a whole number from 1950 to ${new Date().getFullYear() + 1}.`],
    ['year', { year: '2024' }, `Year must be a whole number from 1950 to ${new Date().getFullYear() + 1}.`],
    ['licensePlate', { licensePlate: '' }, 'License plate is required.'],
    ['description', { description: '' }, 'Description is required.'],
    ['dailyPrice', { dailyPrice: 0 }, 'Daily price must be more than 0.'],
    ['dailyPrice', { dailyPrice: -5 }, "Daily price can't be negative."],
    ['weeklyPrice', { weeklyPrice: -1 }, "Weekly price can't be negative."],
    ['transmission', { transmission: 'auto' }, 'Transmission must be one of: Automatic, Manual.'],
    ['fuelType', { fuelType: 'Gas' }, 'Fuel type must be one of: Petrol, Diesel, Hybrid, Electric.'],
    ['seats', { seats: 0 }, 'Seats must be a whole number from 1 to 20.'],
    ['doors', { doors: 11 }, 'Doors must be a whole number from 1 to 10.'],
    ['horsepower', { horsepower: 99.5 }, 'Horsepower must be a whole number from 1 to 3000.'],
    ['carStatus', { carStatus: 'Sold' }, 'Status must be one of: Active, Inactive, Under Maintenance, Retired.'],
    ['images', { images: [] }, 'Add at least one photo.'],
  ])('rejects a bad %s with 400', async (field, change, message) => {
    const res = await asAdmin()
      .post('/api/cars')
      .send({ ...validCar(), ...change })

    expect(res.status).toBe(400)
    expect(res.body.details[field]).toBe(message)
    expect(repo.insertCar).not.toHaveBeenCalled()
  })

  it('refuses two main photos', async () => {
    const car = validCar()
    car.images = car.images.map((image) => ({ ...image, isPrimary: true }))

    const res = await asAdmin().post('/api/cars').send(car)

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ images: 'Only one photo can be the main photo.' })
  })

  it.each(['javascript:alert(1)', 'ftp://example.com/a.jpg', 'uploads/a.jpg', 'https://exa mple.com/a.jpg'])(
    'refuses the photo URL %s',
    async (imageUrl) => {
      const car = validCar()
      car.images[0].imageUrl = imageUrl

      const res = await asAdmin().post('/api/cars').send(car)

      expect(res.status).toBe(400)
      expect(res.body.details['images.0.imageUrl']).toBe('Photo URL must start with http://, https:// or /uploads/.')
    },
  )

  it('lists every invalid field at once', async () => {
    const res = await asAdmin().post('/api/cars').send({ brand: '' })

    expect(res.status).toBe(400)
    expect(Object.keys(res.body.details)).toEqual(
      expect.arrayContaining(['brand', 'model', 'year', 'licensePlate', 'description', 'dailyPrice', 'seats', 'images']),
    )
  })

  it('refuses a category or features that do not exist (400)', async () => {
    repo.countExisting.mockResolvedValue(0)

    const res = await asAdmin().post('/api/cars').send(validCar())

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({
      categoryId: 'This category does not exist.',
      featureIds: 'One or more of these features do not exist.',
    })
    expect(repo.insertCar).not.toHaveBeenCalled()
  })

  it('refuses a license plate another car already has (409)', async () => {
    repo.insertCar.mockRejectedValue(Object.assign(new Error('duplicate'), { code: '23505', constraint: 'cars_license_plate_key' }))

    const res = await asAdmin().post('/api/cars').send(validCar())

    expect(res.status).toBe(409)
    expect(res.body.details).toEqual({ licensePlate: 'Another car already has this license plate.' })
  })

  it('explains a category or feature deleted while saving (400)', async () => {
    repo.insertCar.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }))

    const res = await asAdmin().post('/api/cars').send(validCar())

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('A category or feature of this car no longer exists. Reload and try again.')
  })
})

describe('PUT /api/cars/:id (admin)', () => {
  it('updates the car and returns the saved version', async () => {
    repo.findCarById.mockResolvedValue(savedRow({ daily_price: '39.00', car_status: 'Retired' }))

    const res = await asAdmin()
      .put('/api/cars/18')
      .send({ ...validCar(), dailyPrice: 39, carStatus: 'Retired' })

    expect(res.status).toBe(200)
    expect(repo.updateCarById).toHaveBeenCalledWith(18, expect.objectContaining({ dailyPrice: 39, carStatus: 'Retired' }))
    expect(res.body).toMatchObject({ dailyPrice: 39, carStatus: 'Retired' })
  })

  it('answers 404 for a car that does not exist', async () => {
    repo.updateCarById.mockResolvedValue(false)

    const res = await asAdmin().put('/api/cars/999').send(validCar())

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Car not found.' })
  })

  it('validates the body like creating does', async () => {
    const res = await asAdmin()
      .put('/api/cars/18')
      .send({ ...validCar(), seats: 0 })

    expect(res.status).toBe(400)
    expect(repo.updateCarById).not.toHaveBeenCalled()
  })

  it('refuses a license plate another car already has (409)', async () => {
    repo.updateCarById.mockRejectedValue(Object.assign(new Error('dup'), { code: '23505', constraint: 'cars_license_plate_key' }))

    expect((await asAdmin().put('/api/cars/18').send(validCar())).status).toBe(409)
  })
})

describe('DELETE /api/cars/:id (admin)', () => {
  it('deletes a car that was never booked (204)', async () => {
    const res = await asAdmin().delete('/api/cars/18')

    expect(res.status).toBe(204)
    expect(repo.deleteCarById).toHaveBeenCalledWith(18)
  })

  it('refuses to delete a car with bookings (409), so its history is kept', async () => {
    repo.carHasBookings.mockResolvedValue(true)

    const res = await asAdmin().delete('/api/cars/2')

    expect(res.status).toBe(409)
    expect(res.body.error).toBe('This car has bookings, so it can’t be deleted. Set its status to Retired instead.')
    expect(repo.deleteCarById).not.toHaveBeenCalled()
  })

  it('turns a booking made at the same moment into 409', async () => {
    repo.deleteCarById.mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' }))

    expect((await asAdmin().delete('/api/cars/18')).status).toBe(409)
  })

  it('answers 404 for a car that does not exist', async () => {
    repo.deleteCarById.mockResolvedValue(false)

    expect((await asAdmin().delete('/api/cars/999')).status).toBe(404)
  })
})

describe('POST /api/cars/images (admin)', () => {
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)])
  const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)])
  const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(64)])
  const savedFiles = () => (existsSync(path.join(uploadDir, 'cars')) ? readdirSync(path.join(uploadDir, 'cars')) : [])

  it.each([
    ['PNG', PNG, 'image/png', '.png'],
    ['JPG', JPG, 'image/jpeg', '.jpg'],
    ['WEBP', WEBP, 'image/webp', '.webp'],
  ])('accepts a %s photo, saves it under a random name and returns its address', async (_name, bytes, type, extension) => {
    const res = await asAdmin().post('/api/cars/images').attach('image', bytes, { filename: 'my photo', contentType: type })

    expect(res.status).toBe(201)
    expect(res.body.imageUrl).toMatch(new RegExp(`^http://127\\.0\\.0\\.1:\\d+/uploads/cars/[0-9a-f-]{36}\\${extension}$`))
    expect(savedFiles()).toContain(path.basename(res.body.imageUrl))
  })

  it('serves an uploaded photo so the website can show it', async () => {
    const upload = await asAdmin().post('/api/cars/images').attach('image', PNG, { filename: 'a.png', contentType: 'image/png' })
    const address = new URL(upload.body.imageUrl).pathname

    const res = await asAdmin().get(address)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('image/png')
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin')
  })

  it.each([
    ['a GIF', Buffer.from('GIF89a'), 'image/gif', 'Only JPG, PNG or WEBP photos are allowed.'],
    ['a text file pretending to be a PNG', Buffer.from('hello, not a photo'), 'image/png', 'This file is not a real JPG, PNG or WEBP photo.'],
    ['a photo over the size limit', Buffer.concat([JPG, Buffer.alloc(1024 * 1024)]), 'image/jpeg', 'The photo can be at most 1 MB.'],
  ])('refuses %s with 400 and saves nothing', async (_name, bytes, type, message) => {
    const before = savedFiles()

    const res = await asAdmin().post('/api/cars/images').attach('image', bytes, { filename: 'x', contentType: type })

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ image: message })
    expect(savedFiles()).toEqual(before)
  })

  it('asks for a photo when none is sent', async () => {
    const res = await asAdmin().post('/api/cars/images')

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ image: 'Choose a photo to upload.' })
  })

  it('refuses two photos at once', async () => {
    const res = await asAdmin()
      .post('/api/cars/images')
      .attach('image', PNG, { filename: 'a.png', contentType: 'image/png' })
      .attach('image', JPG, { filename: 'b.jpg', contentType: 'image/jpeg' })

    expect(res.status).toBe(400)
  })

  it('answers 404 for an uploaded photo that does not exist', async () => {
    expect((await asAdmin().get('/uploads/cars/nope.png')).status).toBe(404)
  })
})
