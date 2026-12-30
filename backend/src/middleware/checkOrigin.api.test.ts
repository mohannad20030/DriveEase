import request from 'supertest'
import { expect, it } from 'vitest'
import { app } from '../app.js'

const OUR_WEBSITE = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

it('refuses a change that comes from another website', async () => {
  const res = await request(app).post('/api/auth/logout').set('Origin', 'https://bad-website.example')

  expect(res.status).toBe(403)
})

it('accepts a change from our website', async () => {
  expect((await request(app).post('/api/auth/logout').set('Origin', OUR_WEBSITE)).status).toBe(200)
})

it('accepts a tool like Postman, which sends no origin', async () => {
  expect((await request(app).post('/api/auth/logout')).status).toBe(200)
})
