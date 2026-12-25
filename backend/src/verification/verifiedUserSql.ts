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
