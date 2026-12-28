import 'dotenv/config'
import { pool, testDatabaseConnection } from '../src/db/database.js'
import { runMigrations } from '../src/db/migrate.js'

// Runs the new migrations and writes the result in the terminal.
async function main() {
  await testDatabaseConnection()
  const newFiles = await runMigrations()

  if (newFiles.length === 0) {
    console.log('The database is up to date.')
  } else {
    console.log(`Finished migrations: ${newFiles.join(', ')}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error('The migrations failed, so nothing was changed.', error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
