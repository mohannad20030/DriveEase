import type { PoolClient } from "pg";
import { withTransaction } from "../db/database.js";

const MY_COMPANIES = `
  SELECT companies.id
  FROM companies
  JOIN customer_profiles ON customer_profiles.id = companies.customer_profile_id
  WHERE customer_profiles.user_id = $1
`;

const MY_DOCUMENTS = `SELECT id FROM user_documents WHERE user_id = $1`;
const MY_COMPANY_DOCUMENTS = `SELECT id FROM company_documents WHERE company_id IN (${MY_COMPANIES})`;

// Deletes an account in one transaction. Returns false if the user still has an open booking.
export async function deleteCustomerAccount(userId: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId]);

    if (await hasOpenBooking(client, userId)) return false;

    await deletePrivateData(client, userId);
    await closeCompanies(client, userId);
    await hidePerson(client, userId);
    return true;
  });
}

// Checks if the user still has a pending or approved booking, also as a driver or a company.
async function hasOpenBooking(client: PoolClient, userId: number): Promise<boolean> {
  const result = await client.query(
    `SELECT 1
     FROM bookings
     WHERE booking_status IN ('Pending', 'Approved')
       AND (
         user_id = $1
         OR company_id IN (${MY_COMPANIES})
         OR id IN (
           SELECT booking_items.booking_id
           FROM booking_items
           JOIN booking_drivers ON booking_drivers.booking_item_id = booking_items.id
           WHERE booking_drivers.driver_user_id = $1
         )
       )
     LIMIT 1`,
    [userId]
  );
  return result.rows.length > 0;
}

// Deletes the documents, photo, notifications, favorites, email and password of the user.
async function deletePrivateData(client: PoolClient, userId: number): Promise<void> {
  await client.query(
    `DELETE FROM verification_reviews
     WHERE document_id IN (${MY_DOCUMENTS}) OR company_document_id IN (${MY_COMPANY_DOCUMENTS})`,
    [userId]
  );
  await client.query(`DELETE FROM company_documents WHERE company_id IN (${MY_COMPANIES})`, [userId]);
  await client.query("DELETE FROM user_documents WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM notifications WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM favorites WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM user_avatars WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM password_reset_tokens WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM user_credentials WHERE user_id = $1", [userId]);
}

// Removes the user from their companies and hides the details of the company they own.
async function closeCompanies(client: PoolClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE company_members SET membership_status = 'Removed'
     WHERE user_id = $1 OR company_id IN (${MY_COMPANIES})`,
    [userId]
  );
  await client.query(
    `UPDATE companies
     SET registration_number = NULL, address = NULL, contact_email = NULL, contact_phone = NULL
     WHERE id IN (${MY_COMPANIES})`,
    [userId]
  );
}

// Replaces the name with "Deleted user". The row stays, because old bookings still need it.
async function hidePerson(client: PoolClient, userId: number): Promise<void> {
  await client.query(
    `UPDATE users
     SET full_name = 'Deleted user', phone = NULL, account_status = 'Deactivated'
     WHERE id = $1`,
    [userId]
  );
  await client.query(
    `INSERT INTO activity_logs (user_id, action, entity, entity_id)
     VALUES ($1, 'ACCOUNT_DELETED', 'users', $1)`,
    [userId]
  );
}
