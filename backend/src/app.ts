import 'dotenv/config'
import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import { carRoutes } from './cars/carRoutes.js'
import { categoryRoutes } from './categories/categoryRoutes.js'
import { featureRoutes } from './features/featureRoutes.js'
import { errorHandler } from './middleware/errorHandler.js'
import { UPLOAD_DIR } from './middleware/upload.js'

const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

export const app: Express = express()

app.disable('x-powered-by')
app.use(helmet())
app.use(
  cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }),
)
// 100 KB fits a car with a long description and 20 photo URLs.
app.use(express.json({ limit: '100kb' }))

app.get('/health', (_req, res) => {
  return res.json({ status: 'ok' })
})

app.use('/api/cars', carRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/features', featureRoutes)

// Uploaded photos. The website runs on another port, so allow it to show them.
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    next()
  },
  express.static(UPLOAD_DIR, { fallthrough: false, index: false, dotfiles: 'deny' }),
)

app.use((_req, res) => {
  return res.status(404).json({ error: 'Route not found.' })
})

app.use(errorHandler)
