import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PoolClient } from 'pg'
import { withTransaction } from './database.js'

const DATABASE_FOLDER = path.join(process.cwd(), 'src', 'db')
const MIGRATIONS_FOLDER = path.join(DATABASE_FOLDER, 'migrations')
const LAST_MIGRATION_RUN_BY_HAND = '012_index_notifications_user_read.sql'
const LOCK_NUMBER = 32

// Runs the new migration files that did not run before, and returns their names.
export async function runMigrations(migrationsFolder = MIGRATIONS_FOLDER): Promise<string[]> {
  const files = await getMigrationFiles(migrationsFolder)

  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_NUMBER])

    if (!(await tableExists(client, 'schema_migrations'))) {
      await createMigrationsTable(client, files)
    }

    const finishedFiles = await getFinishedFiles(client)
    const newFiles = files.filter((file) => !finishedFiles.includes(file))

    for (const file of newFiles) {
      await client.query(await readFile(path.join(migrationsFolder, file), 'utf8'))
      await markAsFinished(client, file)
    }
    return newFiles
  })
}

// Gets the names of all the .sql files, in order.
async function getMigrationFiles(folder: string): Promise<string[]> {
  const files = await readdir(folder)
  return files.filter((file) => file.endsWith('.sql')).sort()
}

// Checks if a table exists in the database.
async function tableExists(client: PoolClient, tableName: string): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>('SELECT to_regclass($1) IS NOT NULL AS exists', [tableName])
  return result.rows[0].exists
}

// Creates the table that remembers which files already ran. A new database also gets all our tables from
// schema.sql.
async function createMigrationsTable(client: PoolClient, files: string[]): Promise<void> {
  const isNewDatabase = !(await tableExists(client, 'users'))
  if (isNewDatabase) {
    await client.query(await readFile(path.join(DATABASE_FOLDER, 'schema.sql'), 'utf8'))
  }

  await client.query(`
    CREATE TABLE schema_migrations (
      file_name VARCHAR(200) PRIMARY KEY,
      finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const alreadyInDatabase = isNewDatabase ? files : files.filter((file) => file <= LAST_MIGRATION_RUN_BY_HAND)
  for (const file of alreadyInDatabase) {
    await markAsFinished(client, file)
  }
}

// Gets the names of the files that already ran.
async function getFinishedFiles(client: PoolClient): Promise<string[]> {
  const result = await client.query<{ fileName: string }>('SELECT file_name AS "fileName" FROM schema_migrations')
  return result.rows.map((row) => row.fileName)
}

// Remembers that this file ran, so it does not run again.
async function markAsFinished(client: PoolClient, file: string): Promise<void> {
  await client.query('INSERT INTO schema_migrations (file_name) VALUES ($1)', [file])
}
