import 'dotenv/config'
import { app } from './app.js'
import { pool, testDatabaseConnection } from './db/database.js'

const port = Number(process.env.PORT ?? 3000)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

async function start(): Promise<void> {
  try {
    await testDatabaseConnection()
  } catch (error) {
    console.error('Failed to connect to the PostgreSQL database.', error)
    await pool.end().catch(() => undefined)
    process.exitCode = 1
    return
  }

  const server = app.listen(port, () => {
    console.log(`DriveEase API listening on http://localhost:${port}`)
  })

  let isShuttingDown = false

  function shutdown(): void {
    if (isShuttingDown) return
    isShuttingDown = true

    server.close(() => {
      pool
        .end()
        .then(() => console.log('Server stopped.'))
        .catch((error: unknown) => {
          console.error('Failed to close the PostgreSQL connection pool.', error)
          process.exitCode = 1
        })
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

start().catch((error: unknown) => {
  console.error('Failed to start the server.', error)
  process.exitCode = 1
})
