import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { HttpError } from '../errors/httpError.js'

/** Folder for uploaded files (UPLOAD_DIR in .env), served at /uploads. */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads')
const MAX_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB ?? 5)

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

/** The first bytes of each allowed format, to catch files that only pretend to be images. */
const startsLikeImage = (bytes: Buffer) =>
  (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) || // JPEG
  bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) || // PNG
  (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') // WEBP

/**
 * Accepts one image in the "image" form field (JPG, PNG or WEBP, up to
 * MAX_UPLOAD_SIZE_MB) and saves it as uploads/<folder>/<random name>.
 */
export function imageUpload(folder: string) {
  const destination = path.join(UPLOAD_DIR, folder)
  mkdirSync(destination, { recursive: true })

  const upload = multer({
    // Kept in memory first so the content can be checked before anything is written to disk.
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, accept) => {
      if (IMAGE_TYPES[file.mimetype]) return accept(null, true)
      accept(new HttpError(400, 'Only JPG, PNG or WEBP photos are allowed.', { image: 'Only JPG, PNG or WEBP photos are allowed.' }))
    },
  }).single('image')

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, async (error: unknown) => {
      try {
        if (error instanceof multer.MulterError) {
          const message =
            error.code === 'LIMIT_FILE_SIZE' ? `The photo can be at most ${MAX_SIZE_MB} MB.` : 'Send one photo in the "image" field.'
          throw new HttpError(400, message, { image: message })
        }
        if (error) throw error
        if (req.file) {
          if (!startsLikeImage(req.file.buffer)) {
            throw new HttpError(400, 'This file is not a real JPG, PNG or WEBP photo.', {
              image: 'This file is not a real JPG, PNG or WEBP photo.',
            })
          }
          // A random name, so uploads never overwrite each other and the name can't be guessed.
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
