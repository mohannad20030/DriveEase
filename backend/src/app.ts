import 'dotenv/config'
import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import authRoutes from './auth/authRoutes.js'
import { carRoutes } from './cars/carRoutes.js'
import { categoryRoutes } from './categories/categoryRoutes.js'
import companyRoutes from './companies/companyRoutes.js'
import { customerRoutes } from './customers/customerRoutes.js'
import { assistantRoutes } from './assistant/assistantRoutes.js'
import { activityLogRoutes } from './activityLogs/activityLogRoutes.js'
import { testDatabaseConnection } from './db/database.js'
import { deliveryRoutes } from './deliveries/deliveryRoutes.js'
import { favoriteRoutes } from './favorites/favoriteRoutes.js'
import { featureRoutes } from './features/featureRoutes.js'
import { invoiceRoutes } from './invoices/invoiceRoutes.js'
import { paymentRoutes } from './payments/paymentRoutes.js'
import { reportRoutes } from './reports/reportRoutes.js'
import { reviewRoutes } from './reviews/reviewRoutes.js'
import { maintenanceRoutes } from './maintenance/maintenanceRoutes.js'
import userRoutes from './users/userRoutes.js'
import { errorHandler } from './middleware/errorHandler.js'
import { bookingRoutes } from './bookings/bookingRoutes.js'
import verificationRoutes, { companyDocumentRoutes } from './verification/verificationRoutes.js'
import memberRoutes from './companies/memberRoutes.js'
import { checkOrigin } from './middleware/checkOrigin.js'
import { notificationRoutes } from './notifications/notificationRoutes.js'

const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

export const app: Express = express()

app.disable('x-powered-by')
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1)
}
app.use(helmet())
app.use(
  cors({
    origin: corsOrigin,
    // Lets the browser send the access_token cookie to the API.
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }),
)
app.use(checkOrigin(corsOrigin))
app.use(express.json({ limit: '100kb' }))

app.get('/health', async (_req, res) => {
  try {
    await testDatabaseConnection()
    return res.json({ status: 'ok' })
  } catch (error) {
    console.error('The health check failed.', error)
    return res.status(503).json({ status: 'database unavailable' })
  }
})

app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/users', customerRoutes)
app.use('/api/cars', carRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/features', featureRoutes)
app.use('/api/favorites', favoriteRoutes)
app.use('/api/reviews', reviewRoutes)
app.use('/api/bookings/locations', deliveryRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/documents', verificationRoutes)
app.use('/api/companies', companyRoutes)
app.use('/api/companies', memberRoutes)
app.use('/api/companies', companyDocumentRoutes)
app.use('/api/maintenance', maintenanceRoutes)
app.use('/api/invoices', invoiceRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/activity-logs', activityLogRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/assistant', assistantRoutes)

app.use((_req, res) => {
  return res.status(404).json({ error: 'Route not found.' })
})

app.use(errorHandler)
