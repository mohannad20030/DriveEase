/**
 * Creates the admin account, or resets its password if it already exists.
 * Safe to run many times:  npm run seed:admin
 *
 * Needs in .env:  ADMIN_PASSWORD=...   (and optionally ADMIN_EMAIL, ADMIN_NAME)
 * The password is hashed with argon2, like every other password in DriveEase.
 */
import 'dotenv/config'
import { pool, testDatabaseConnection } from '../src/db/database.js'
import { hashPassword } from '../src/utils/password.js'

const email = (process.env.ADMIN_EMAIL ?? 'admin@driveease.com').trim().toLowerCase()
const fullName = process.env.ADMIN_NAME ?? 'DriveEase Admin'
const password = process.env.ADMIN_PASSWORD

async function main() {
  if (!password || password.length < 8) {
    throw new Error('Set ADMIN_PASSWORD (at least 8 characters) in .env before running this.')
  }
  await testDatabaseConnection()

  const { rows } = await pool.query<{ id: number; created: boolean }>(
    `INSERT INTO users (full_name, email, password_hash, role, account_status)
     VALUES ($1, $2, $3, 'Admin', 'Active')
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash, role = 'Admin', account_status = 'Active'
     RETURNING id, (xmax = 0) AS created`,
    [fullName, email, await hashPassword(password)],
  )
  console.log(`${rows[0].created ? 'Created' : 'Updated'} admin ${email} (id ${rows[0].id}).`)
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
