import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./db/database.js', () => ({ pool: {}, withTransaction: vi.fn(), testDatabaseConnection: vi.fn() }))

import { app } from './app.js'
import { testDatabaseConnection } from './db/database.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /health', () => {
  it('answers ok when the database works', async () => {
    vi.mocked(testDatabaseConnection).mockResolvedValue()

    const res = await request(app).get('/health')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })

  it('answers 503 without details when the database does not work', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.mocked(testDatabaseConnection).mockRejectedValue(new Error('password of the database is wrong'))

    const res = await request(app).get('/health')

    expect(res.status).toBe(503)
    expect(res.body).toEqual({ status: 'database unavailable' })
  })
})
