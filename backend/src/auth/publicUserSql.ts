export const PUBLIC_USER_COLUMNS = `
  users.id,
  users.full_name AS "fullName",
  user_credentials.email,
  users.phone,
  users.role,
  users.account_status AS "accountStatus",
  '/api/users/avatars/' || user_avatars.id AS "profileImageUrl",
  users.created_at AS "createdAt",
  customer_profiles.customer_type AS "customerType",
  companies.id AS "companyId",
  EXISTS (
    SELECT 1 FROM user_documents
    WHERE user_documents.user_id = users.id
      AND user_documents.verification_status = 'Approved'
  ) AS "isVerified"`;

export const PUBLIC_USER_TABLES = `
  users
  JOIN user_credentials ON user_credentials.user_id = users.id
  LEFT JOIN user_avatars ON user_avatars.user_id = users.id
  LEFT JOIN customer_profiles ON customer_profiles.user_id = users.id
  LEFT JOIN companies ON companies.customer_profile_id = customer_profiles.id`;
