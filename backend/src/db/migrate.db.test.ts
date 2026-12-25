import 'dotenv/config'
import { mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const testDatabaseUrl = process.env.TEST_DATABASE_URL
const NEW_FILE = '013_add_test_table.sql'

describe.skipIf(!testDatabaseUrl)('the migrations with a real database', () => {
  let pool: Pool
  let runMigrations: typeof import('./migrate.js')['runMigrations']
  let folder: string

  async function count(table: string): Promise<number> {
    const result = await pool.query(`SELECT COUNT(*)::int AS total FROM ${table}`)
    return result.rows[0].total
  }

  async function emptyDatabase(): Promise<void> {
    await pool?.query('DROP SCHEMA public CASCADE')
    await pool?.query('CREATE SCHEMA public')
  }

  beforeAll(async () => {
    const databaseName = new URL(testDatabaseUrl!).pathname.slice(1)
    if (!databaseName.endsWith('_test')) {
      throw new Error(`These tests delete data, so the name of "${databaseName}" must end in "_test".`)
    }
    process.env.DATABASE_URL = testDatabaseUrl
    ;({ pool } = await import('./database.js'))
    ;({ runMigrations } = await import('./migrate.js'))
  })

  beforeEach(async () => {
    await emptyDatabase()
    folder = await mkdtemp(path.join(tmpdir(), 'migrations-'))
    await writeFile(path.join(folder, '012_index_notifications_user_read.sql'), 'SELECT this_must_never_run()')
  })

  afterAll(async () => {
    await emptyDatabase()
    await pool?.end()
  })

  it('creates all the tables in an empty database', async () => {
    expect(await runMigrations()).toEqual([])

    const files = await readdir(path.join(process.cwd(), 'src/db/migrations'))
    expect(await count('schema_migrations')).toBe(files.length)
    expect(await count('bookings')).toBe(0)
  })

  it('runs only the new files in a database that was changed by hand before, and keeps its data', async () => {
    await pool.query('CREATE TABLE users (name TEXT)')
    await pool.query("INSERT INTO users VALUES ('Sara')")
    await writeFile(path.join(folder, NEW_FILE), 'CREATE TABLE migration_test (id INT)')

    expect(await runMigrations(folder)).toEqual([NEW_FILE])
    expect(await count('users')).toBe(1)
    expect(await count('migration_test')).toBe(0)
  })

  it('runs every file only once, even when two servers start together', async () => {
    await pool.query('CREATE TABLE users (name TEXT)')
    await writeFile(path.join(folder, NEW_FILE), 'CREATE TABLE migration_test (id INT)')

    const results = await Promise.all([runMigrations(folder), runMigrations(folder)])

    expect(results.flat()).toEqual([NEW_FILE])
    expect(await runMigrations(folder)).toEqual([])
  })

  it('changes nothing when a file fails', async () => {
    await pool.query('CREATE TABLE users (name TEXT)')
    await writeFile(path.join(folder, NEW_FILE), 'CREATE TABLE migration_test (id INT)')
    await writeFile(path.join(folder, '014_wrong.sql'), 'CREATE TABL oops')

    await expect(runMigrations(folder)).rejects.toThrow('syntax error')

    const result = await pool.query("SELECT to_regclass('migration_test') AS name")
    expect(result.rows[0].name).toBeNull()
  })
})
