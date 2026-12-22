import { removePrivateDocumentFile } from '../middleware/upload.js'
import { createUserDocument, findUserDocumentsByUserId, type UserDocumentRow,} from './verificationRepository.js'
import type { UploadUserDocumentInput } from './verificationValidation.js'

function toPublicDocument(doc: UserDocumentRow) {
  const { fileUrl: _fileUrl, ...safeDoc } = doc
  return safeDoc
}

export async function uploadMyDocument(
  userId: number,
  input: UploadUserDocumentInput,
  storedFilename: string
) {
  try {
    const doc = await createUserDocument({
      userId,
      documentType: input.documentType,
      documentSide: input.documentSide,
      fileUrl: storedFilename,
      expiryDate: input.expiryDate,
    })

    return toPublicDocument(doc)
  } catch (error) {
    await removePrivateDocumentFile(storedFilename)
    throw error
  }
}

export async function getMyDocuments(userId: number) {
  const docs = await findUserDocumentsByUserId(userId)
  return docs.map(toPublicDocument)
}