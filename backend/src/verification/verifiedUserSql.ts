export function isVerifiedUser(userId: string): string {
  const hasApproved = (document: string) => `EXISTS (
    SELECT 1 FROM user_documents
    WHERE user_documents.user_id = ${userId}
      AND user_documents.verification_status = 'Approved'
      AND ${document}
  )`

  const hasId = hasApproved("user_documents.document_type IN ('National ID', 'Passport')")
  const hasLicense = (side: string) =>
    hasApproved(`user_documents.document_type = 'Driving License' AND user_documents.document_side = '${side}'`)

  return `(${hasId} AND ${hasLicense('Front')} AND ${hasLicense('Back')})`
}

export function isVerifiedCustomer(userId: string): string {
  const myCompany = `
    FROM companies
    JOIN customer_profiles AS owners ON owners.id = companies.customer_profile_id
    WHERE owners.user_id = ${userId}`

  return `CASE
    WHEN EXISTS (SELECT 1 ${myCompany}) THEN EXISTS (
      SELECT 1 FROM company_documents
      WHERE company_documents.verification_status = 'Approved'
        AND company_documents.company_id IN (SELECT companies.id ${myCompany})
    )
    ELSE ${isVerifiedUser(userId)}
  END`
}
