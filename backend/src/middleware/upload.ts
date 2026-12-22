import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { HttpError } from '../errors/httpError.js'

/** Folder for public uploaded files (UPLOAD_DIR in .env), served at /uploads. */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads')

/** Private folder for user documents (NOT served statically by Express). */
export const PRIVATE_DOCUMENTS_DIR = path.resolve(
  process.env.PRIVATE_DOCUMENTS_DIR ?? path.join('storage', 'private-documents')
)

const MAX_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB ?? 5)

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

const DOC_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  'application/pdf': '.pdf',
}

/** The first bytes of each allowed format, to catch files that only pretend to be images. */
const startsLikeImage = (bytes: Buffer) =>
  (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) || // JPEG
  bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) || // PNG
  (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') // WEBP

const startsLikeDocument = (bytes: Buffer, mimeType: string) => {
  if (mimeType === 'application/pdf') {
    return bytes.subarray(0, 5).toString('latin1') === '%PDF-'
  }
  return startsLikeImage(bytes)
}

/**
 * Accepts one image in the "image" form field (JPG, PNG or WEBP, up to
 * MAX_UPLOAD_SIZE_MB) and saves it as uploads/<folder>/<random name>.
 */
export function imageUpload(folder: string) {
  const destination = path.join(UPLOAD_DIR, folder)
  mkdirSync(destination, { recursive: true })

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, accept) => {
      if (IMAGE_TYPES[file.mimetype]) return accept(null, true)
      accept(
        new HttpError(400, 'Only JPG, PNG or WEBP photos are allowed.', {
          image: 'Only JPG, PNG or WEBP photos are allowed.',
        })
      )
    },
  }).single('image')

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, async (error: unknown) => {
      try {
        if (error instanceof multer.MulterError) {
          const message =
            error.code === 'LIMIT_FILE_SIZE'
              ? `The photo can be at most ${MAX_SIZE_MB} MB.`
              : 'Send one photo in the "image" field.'
          throw new HttpError(400, message, { image: message })
        }
        if (error) throw error
        if (req.file) {
          if (!startsLikeImage(req.file.buffer)) {
            throw new HttpError(400, 'This file is not a real JPG, PNG or WEBP photo.', {
              image: 'This file is not a real JPG, PNG or WEBP photo.',
            })
          }
          const filename = `${randomUUID()}${IMAGE_TYPES[req.file.mimetype]}`
          await writeFile(path.join(destination, filename), req.file.buffer)
          req.file.filename = filename
        }
        next()
      } catch (failure) {
        next(failure)
      }
    })
  }
}

/**
 * Accepts one private document (PDF, JPG, PNG or WEBP) and stores it in
 * PRIVATE_DOCUMENTS_DIR under a random UUID filename.
 */
export function documentUpload(fieldName = 'file') {
  mkdirSync(PRIVATE_DOCUMENTS_DIR, { recursive: true })

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, accept) => {
      if (DOC_TYPES[file.mimetype]) return accept(null, true)
      accept(
        new HttpError(400, 'Only PDF, JPG, PNG, or WEBP files are allowed.', {
          [fieldName]: 'Only PDF, JPG, PNG, or WEBP files are allowed.',
        })
      )
    },
  }).single(fieldName)

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, async (error: unknown) => {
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
          const filename = `${randomUUID()}${DOC_TYPES[req.file.mimetype]}`
          const fullPath = path.join(PRIVATE_DOCUMENTS_DIR, filename)
          await writeFile(fullPath, req.file.buffer)
          req.file.filename = filename
          req.file.path = fullPath
        }
        next()
      } catch (failure) {
        next(failure)
      }
    })
  }
}

export async function removePrivateDocumentFile(filename: string) {
  const safeName = path.basename(filename)
  await unlink(path.join(PRIVATE_DOCUMENTS_DIR, safeName)).catch(() => undefined)
}