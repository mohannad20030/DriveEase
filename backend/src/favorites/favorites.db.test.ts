import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import type { Express } from 'express'
import type { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loginTokenFor, TEST_JWT_SECRET } from '../auth/testUtils.js'

const testDatabaseUrl = process.env.TEST_DATABASE_URL

const SARA = { id: 1, role: 'Customer', accountStatus: 'Active' } as const
const RAMI = { id: 2, role: 'Customer', accountStatus: 'Active' } as const
const ADMIN = { id: 3, role: 'Admin', accountStatus: 'Active' } as const
const KIA_ID = 1
const BMW_ID = 2
const RETIRED_ID = 3

describe.skipIf(!testDatabaseUrl)('favorite cars with a real database', () => {
  let app: Express
  let pool: Pool

  function send(method: 'get' | 'put' | 'delete', path: string, user: typeof SARA | typeof RAMI | typeof ADMIN = SARA) {
    return request(app)[method](`/api/favorites${path}`).set('Authorization', `Bearer ${loginTokenFor(user)}`)
  }

  async function getFavoriteIds(user: typeof SARA | typeof RAMI = SARA) {
    const res = await send('get', '', user)
    expect(res.status).toBe(200)
    return res.body.map((car: { id: number }) => car.id)
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    process.env.JWT_SECRET = TEST_JWT_SECRET
    ;({ pool } = await import('../db/database.js'))
    ;({ app } = await import('../app.js'))
    await pool.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'))
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE users, cars RESTART IDENTITY CASCADE')
    await pool.query(`
      INSERT INTO users (full_name, role, account_status)
      VALUES ('Sara Haddad', 'Customer', 'Active'), ('Rami Khoury', 'Customer', 'Active'), ('Admin', 'Admin', 'Active');
      INSERT INTO cars (brand, model, year, license_plate, description, daily_price, transmission, fuel_type, seats, doors, car_status)
      VALUES
        ('Kia', 'Rio', 2024, 'T-1', 'Small car', 50, 'Automatic', 'Petrol', 5, 5, 'Active'),
        ('BMW', 'M4', 2024, 'T-2', 'Fast car', 200, 'Automatic', 'Petrol', 4, 2, 'Active'),
        ('Audi', 'A3', 2015, 'T-3', 'Old car', 40, 'Automatic', 'Petrol', 5, 5, 'Retired');
    `)
  })

  afterAll(async () => {
    await pool?.end()
  })

  it('adds, lists and removes favorites, the newest first', async () => {
    expect((await send('put', `/${KIA_ID}`)).status).toBe(204)
    expect((await send('put', `/${BMW_ID}`)).status).toBe(204)
    expect(await getFavoriteIds()).toEqual([BMW_ID, KIA_ID])

    expect((await send('delete', `/${BMW_ID}`)).status).toBe(204)
    expect(await getFavoriteIds()).toEqual([KIA_ID])
  })

  it('saves the same car only once', async () => {
    await send('put', `/${KIA_ID}`)
    expect((await send('put', `/${KIA_ID}`)).status).toBe(204)
    expect(await getFavoriteIds()).toEqual([KIA_ID])
  })

  it('keeps the favorites of every customer separate', async () => {
    await send('put', `/${KIA_ID}`, SARA)
    await send('delete', `/${KIA_ID}`, RAMI)

    expect(await getFavoriteIds(SARA)).toEqual([KIA_ID])
    expect(await getFavoriteIds(RAMI)).toEqual([])
  })

  it('refuses cars that customers cannot see', async () => {
    expect((await send('put', `/${RETIRED_ID}`)).status).toBe(404)
    expect((await send('put', '/99')).status).toBe(404)
    expect((await send('put', '/abc')).status).toBe(400)
  })

  it('hides a favorite car that was retired later', async () => {
    await send('put', `/${KIA_ID}`)
    await pool.query("UPDATE cars SET car_status = 'Retired' WHERE id = $1", [KIA_ID])
    expect(await getFavoriteIds()).toEqual([])
  })

  it('works only for logged-in customers', async () => {
    expect((await request(app).get('/api/favorites')).status).toBe(401)
    expect((await send('get', '', ADMIN)).status).toBe(403)
  })
})
