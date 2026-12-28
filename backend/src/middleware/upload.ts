import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { HttpError } from '../errors/httpError.js'

const MAX_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB ?? 5)

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf']

/** The first bytes of each allowed format, to catch files that only pretend to be images. */
const startsLikeImage = (bytes: Buffer) =>
  (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) || // JPEG
  bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) || // PNG
  (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') // WEBP

// Checks the first bytes of the file, to be sure that it is really a PDF or a photo.
const startsLikeDocument = (bytes: Buffer, mimeType: string) => {
  if (mimeType === 'application/pdf') {
    return bytes.subarray(0, 5).toString('latin1') === '%PDF-'
  }
  return startsLikeImage(bytes)
}

const MAX_AVATAR_SIZE_MB = 1

// Accepts one photo, and refuses a wrong type, a photo that is too big or a fake one.
function receiveImage(maxSizeMb: number) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSizeMb * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, accept) => {
      if (IMAGE_TYPES.includes(file.mimetype)) return accept(null, true)
      accept(
        new HttpError(400, 'Only JPG, PNG or WEBP photos are allowed.', {
          image: 'Only JPG, PNG or WEBP photos are allowed.',
        })
      )
    },
  }).single('image')

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, (error: unknown) => {
      try {
        if (error instanceof multer.MulterError) {
          const message =
            error.code === 'LIMIT_FILE_SIZE'
              ? `The photo can be at most ${maxSizeMb} MB.`
              : 'Send one photo in the "image" field.'
          throw new HttpError(400, message, { image: message })
        }
        if (error) throw error
        if (req.file && !startsLikeImage(req.file.buffer)) {
          throw new HttpError(400, 'This file is not a real JPG, PNG or WEBP photo.', {
            image: 'This file is not a real JPG, PNG or WEBP photo.',
          })
        }
        next()
      } catch (failure) {
        next(failure)
      }
    })
  }
}

export const avatarUpload = receiveImage(MAX_AVATAR_SIZE_MB)
export const carPhotoUpload = receiveImage(MAX_SIZE_MB)

/**
 * Accepts one private document (PDF, JPG, PNG or WEBP) and keeps it in memory,
 * because documents are saved in the database.
 */
export function documentUpload(fieldName = 'file') {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, accept) => {
      if (DOCUMENT_TYPES.includes(file.mimetype)) return accept(null, true)
      accept(
        new HttpError(400, 'Only PDF, JPG, PNG, or WEBP files are allowed.', {
          [fieldName]: 'Only PDF, JPG, PNG, or WEBP files are allowed.',
        })
      )
    },
  }).single(fieldName)

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, (error: unknown) => {
      try {
        if (error instanceof multer.MulterError) {
          const message =
            error.code === 'LIMIT_FILE_SIZE'
              ? `The document can be at most ${MAX_SIZE_MB} MB.`
              : `Send one document in the "${fieldName}" field.`
          throw new HttpError(400, message, { [fieldName]: message })
        }
        if (error) throw error

        if (req.file) {
          if (!startsLikeDocument(req.file.buffer, req.file.mimetype)) {
            throw new HttpError(400, 'File contents do not match its declared type.', {
              [fieldName]: 'File contents do not match its declared type.',
            })
          }
        }
        next()
      } catch (failure) {
        next(failure)
      }
    })
  }
}
