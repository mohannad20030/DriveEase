import { pool } from "../db/database.js"; // match your export in backend/src/db

export interface AuthUserRow {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string | null;
  role: string;
  accountStatus: string;
  profileImageUrl: string | null;
  customerType: string | null;
  companyId: number | null;
}

export interface CreateCustomerParams {
  fullName: string;
  email: string;
  passwordHash: string;
  phone?: string | null;
  customerType: "INDIVIDUAL" | "COMPANY";
  companyName?: string;
  registrationNumber?: string | null;
  address?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

export async function findUserByEmail(email: string): Promise<AuthUserRow | null> {
  const { rows } = await pool.query<AuthUserRow>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.password_hash AS "passwordHash",
       u.phone,
       u.role,
       u.account_status AS "accountStatus",
       u.profile_image_url AS "profileImageUrl",
       cp.customer_type AS "customerType",
       c.id AS "companyId"
     FROM users u
     LEFT JOIN customer_profiles cp ON cp.user_id = u.id
     LEFT JOIN companies c ON c.customer_profile_id = cp.id
     WHERE LOWER(u.email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  return rows[0] ?? null;
}

export async function createCustomerWithProfile(
  params: CreateCustomerParams
): Promise<Omit<AuthUserRow, "passwordHash">> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const userResult = await client.query<{
      id: number;
      fullName: string;
      email: string;
      phone: string | null;
      role: string;
      accountStatus: string;
      profileImageUrl: string | null;
    }>(
      `INSERT INTO users (
         full_name,
         email,
         password_hash,
         phone,
         role,
         account_status
       )
       VALUES ($1, LOWER($2), $3, $4, 'CUSTOMER', 'Active')
       RETURNING
         id,
         full_name AS "fullName",
         email,
         phone,
         role,
         account_status AS "accountStatus",
         profile_image_url AS "profileImageUrl"`,
      [params.fullName, params.email, params.passwordHash, params.phone ?? null]
    );

    const user = userResult.rows[0];

    const profileResult = await client.query<{ id: number; customerType: string }>(
      `INSERT INTO customer_profiles (user_id, customer_type)
       VALUES ($1, $2)
       RETURNING id, customer_type AS "customerType"`,
      [user.id, params.customerType]
    );

    const profile = profileResult.rows[0];
    let companyId: number | null = null;

    if (params.customerType === "COMPANY") {
      const companyResult = await client.query<{ id: number }>(
        `INSERT INTO companies (
           customer_profile_id,
           company_name,
           registration_number,
           address,
           contact_email,
           contact_phone
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          profile.id,
          params.companyName,
          params.registrationNumber ?? null,
          params.address ?? null,
          params.contactEmail ?? params.email,
          params.contactPhone ?? params.phone ?? null,
        ]
      );
      companyId = companyResult.rows[0].id;
    }

    await client.query("COMMIT");

    return {
      ...user,
      customerType: profile.customerType,
      companyId,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}