import 'dotenv/config'
import pg, { type PoolClient } from 'pg'

const { Pool } = pg
const databaseUrl = process.env.DATABASE_URL

const MISSING_URL = 'DATABASE_URL must be set to a PostgreSQL connection string.'

export const pool = new Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

pool.on('error', (error) => {
  console.error('Unexpected error on an idle PostgreSQL client.', error)
})

/** Called when the server starts, so it refuses to run without a working database. */
export async function testDatabaseConnection(): Promise<void> {
  // Checked here rather than when this file loads, so tests that never use the
  // database (they replace it with fakes) can still load the app.
  if (!databaseUrl) throw new Error(MISSING_URL)
  await pool.query('SELECT 1')
}

/**
 * Runs several queries as one transaction: either all of them are saved, or,
 * if anything fails, none of them are.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
