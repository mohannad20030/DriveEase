import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg
const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set to a PostgreSQL connection string.')
}

export const pool = new Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

pool.on('error', (error) => {
  console.error('Unexpected error on an idle PostgreSQL client.', error)
})

export async function testDatabaseConnection(): Promise<void> {
  await pool.query('SELECT 1')
}
