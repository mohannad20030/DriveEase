import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { removePrivateDocumentFile } from '../middleware/upload.js'
import { getMyDocuments, uploadMyDocument } from './verificationService.js'
import { uploadUserDocumentSchema } from './verificationValidation.js'

export async function handleUploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.file) {
      throw new HttpError(400, 'Document file is required.', {
        file: 'Document file is required.',
      })
    }

    const parsed = uploadUserDocumentSchema.safeParse(req.body)
    if (!parsed.success) {
      await removePrivateDocumentFile(req.file.filename)

      const fieldErrors: Record<string, string> = {}
      for (const [field, messages] of Object.entries(parsed.error.flatten().fieldErrors)) {
        if (messages?.[0]) {
          fieldErrors[field] = messages[0]
        }
      }

      throw new HttpError(400, 'Invalid document data.', fieldErrors)
    }

    const userId = req.user!.id
    const document = await uploadMyDocument(userId, parsed.data, req.file.filename)
    res.status(201).json({ document })
  } catch (error) {
    next(error)
  }
}

export async function handleGetMyDocuments(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const userId = req.user!.id
    const documents = await getMyDocuments(userId)
    res.status(200).json({ documents })
  } catch (error) {
    next(error)
  }
}