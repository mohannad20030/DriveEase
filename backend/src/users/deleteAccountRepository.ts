import type { PoolClient } from "pg";
import { withTransaction } from "../db/database.js";

const MY_COMPANIES = `
  SELECT companies.id
  FROM companies
  JOIN customer_profiles ON customer_profiles.id = companies.customer_profile_id
  WHERE customer_profiles.user_id = $1
`;

// Deletes a user. The database also deletes all their rows in the other tables (ON DELETE CASCADE).
// Returns false if the user still has an open booking.
export async function deleteCustomerAccount(userId: number): Promise<boolean> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId]);

    if (await hasOpenBooking(client, userId)) return false;

    await client.query("DELETE FROM users WHERE id = $1", [userId]);
    await client.query(
      `INSERT INTO activity_logs (user_id, action, entity, entity_id)
       VALUES (NULL, 'ACCOUNT_DELETED', 'users', $1)`,
      [userId]
    );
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
