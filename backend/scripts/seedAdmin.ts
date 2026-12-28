import 'dotenv/config'
import { pool, testDatabaseConnection, withTransaction } from '../src/db/database.js'
import { hashPassword } from '../src/utils/password.js'

const email = (process.env.ADMIN_EMAIL ?? 'admin@driveease.com').trim().toLowerCase()
const fullName = process.env.ADMIN_NAME ?? 'DriveEase Admin'
const password = process.env.ADMIN_PASSWORD

// Creates the admin from the .env file. If the email already exists, it becomes an admin with the new
// password.
async function main() {
  if (!password || password.length < 8) {
    throw new Error('Set ADMIN_PASSWORD (at least 8 characters) in .env before running this.')
  }
  await testDatabaseConnection()
  const passwordHash = await hashPassword(password)

  const adminId = await withTransaction(async (client) => {
    const existing = await client.query<{ userId: number }>(
      `SELECT user_id AS "userId" FROM user_credentials WHERE email = $1`,
      [email],
    )

    if (existing.rows.length > 0) {
      const id = existing.rows[0].userId
      await client.query(`UPDATE users SET role = 'Admin', account_status = 'Active' WHERE id = $1`, [id])
      await client.query(
        `UPDATE user_credentials SET password_hash = $2, password_changed_at = NOW() WHERE user_id = $1`,
        [id, passwordHash],
      )
      return id
    }

    const userResult = await client.query<{ id: number }>(
      `INSERT INTO users (full_name, role, account_status)
       VALUES ($1, 'Admin', 'Active')
       RETURNING id`,
      [fullName],
    )
    const id = userResult.rows[0].id

    await client.query(
      `INSERT INTO user_credentials (user_id, email, password_hash) VALUES ($1, $2, $3)`,
      [id, email, passwordHash],
    )
    return id
  })

  console.log(`Admin ${email} is ready (id ${adminId}).`)
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
