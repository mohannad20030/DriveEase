import 'dotenv/config'
import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import { errorHandler } from './middleware/errorHandler.js'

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
app.use(express.json({ limit: '10kb' }))

app.get('/health', (_req, res) => {
  return res.json({ status: 'ok' })
})

// Feature routes go here, for example:
// app.use('/api/auth', authRoutes)
// app.use('/api/cars', carRoutes)
// app.use('/api/bookings', bookingRoutes)

app.use((_req, res) => {
  return res.status(404).json({ error: 'Route not found.' })
})

app.use(errorHandler)
