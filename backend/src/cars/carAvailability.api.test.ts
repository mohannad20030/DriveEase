import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./carRepository.js', () => ({
  findCarById: vi.fn(),
}))
vi.mock('../maintenance/maintenanceRepository.js', () => ({
  isCarAvailable: vi.fn(),
  getCarSchedule: vi.fn(),
}))

import { app } from '../app.js'
import { isCarAvailable } from '../maintenance/maintenanceRepository.js'
import { findCarById, type CarRow } from './carRepository.js'

const START = '2027-01-10T08:00:00.000Z'
const END = '2027-01-12T08:00:00.000Z'

function checkDates(startDate: string, endDate: string) {
  return request(app).get('/api/cars/3/availability').query({ startDate, endDate })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(findCarById).mockResolvedValue({ id: 3 } as CarRow)
  vi.mocked(isCarAvailable).mockResolvedValue(true)
})

describe('GET /api/cars/:id/availability', () => {
  it('says the car is free, in the format the website reads', async () => {
    const res = await checkDates(START, END)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ available: true, reason: null })
    expect(isCarAvailable).toHaveBeenCalledWith(3, START, END)
  })

  it('says the car is not free and explains why', async () => {
    vi.mocked(isCarAvailable).mockResolvedValue(false)

    const res = await checkDates(START, END)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      available: false,
      reason: 'This car is not free for these dates. Please choose other dates.',
    })
  })

  it('allows a rental that starts and ends on the same day', async () => {
    const res = await checkDates('2027-01-10T08:00:00.000Z', '2027-01-10T18:00:00.000Z')

    expect(res.status).toBe(200)
  })

  it('refuses an end date before the start date', async () => {
    const res = await checkDates(END, START)

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ endDate: 'End date must be later than start date.' })
  })

  it('refuses a value that is not a date', async () => {
    const res = await checkDates('tomorrow', END)

    expect(res.status).toBe(400)
    expect(res.body.details).toEqual({ startDate: 'Choose a valid start date and time.' })
  })

  it('answers 404 for a car that does not exist', async () => {
    vi.mocked(findCarById).mockResolvedValue(null)

    expect((await checkDates(START, END)).status).toBe(404)
  })
})
