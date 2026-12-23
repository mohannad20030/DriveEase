import { HttpError } from '../errors/httpError.js'
import { removePrivateDocumentFile } from '../middleware/upload.js'
import {
  createCompanyDocument,
  createUserDocument,
  findCompanyDocumentsByCompanyId,
  findUserDocumentsByUserId,
  isCompanyManager,
  type CompanyDocumentRow,
  type UserDocumentRow,
} from './verificationRepository.js'
import type {
  UploadCompanyDocumentInput,
  UploadUserDocumentInput,
} from './verificationValidation.js'

function toPublicDocument(doc: UserDocumentRow) {
  const { fileUrl: _fileUrl, ...safeDoc } = doc
  return safeDoc
}

function toPublicCompanyDocument(doc: CompanyDocumentRow) {
  const { fileUrl: _fileUrl, ...safeDoc } = doc
  return safeDoc
}

async function assertCompanyManager(companyId: number, userId: number, role: string) {
  const allowed = await isCompanyManager(companyId, userId, role)
  if (!allowed) {
    throw new HttpError(403, 'Only a company manager can access company documents.')
  }
}

export async function uploadMyDocument(
  userId: number,
  input: UploadUserDocumentInput,
  storedFilename: string,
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

export async function uploadCompanyDocument(
  companyId: number,
  actor: { id: number; role: string },
  input: UploadCompanyDocumentInput,
  storedFilename: string,
) {
  try {
    await assertCompanyManager(companyId, actor.id, actor.role)

    const doc = await createCompanyDocument({
      companyId,
      documentType: input.documentType,
      fileUrl: storedFilename,
    })

    return toPublicCompanyDocument(doc)
  } catch (error) {
    await removePrivateDocumentFile(storedFilename)
    throw error
  }
}

export async function getCompanyDocuments(
  companyId: number,
  actor: { id: number; role: string },
) {
  await assertCompanyManager(companyId, actor.id, actor.role)
  const docs = await findCompanyDocumentsByCompanyId(companyId)
  return docs.map(toPublicCompanyDocument)
}