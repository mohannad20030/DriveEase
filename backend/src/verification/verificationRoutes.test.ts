import { readdir, rm } from 'node:fs/promises'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIVATE_DOCUMENTS_DIR } from '../middleware/upload.js'

// Mock auth so we can test routes without generating real JWTs / hitting users table
vi.mock('../middleware/auth.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { id: 1, role: 'Customer', accountStatus: 'Active' }
    next()
  },
  optionalAuthenticate: (_req: any, _res: any, next: any) => next(),
}))

// Mock the repository so tests don't require a live Postgres connection
const mockCreateUserDocument = vi.fn()
const mockFindUserDocumentsByUserId = vi.fn()

vi.mock('./verificationRepository.js', () => ({
  createUserDocument: (...args: unknown[]) => mockCreateUserDocument(...args),
  findUserDocumentsByUserId: (...args: unknown[]) => mockFindUserDocumentsByUserId(...args),
}))

import { app } from '../app.js'

// Minimal valid PDF header bytes so magic-byte validation passes
const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF')

describe('/api/documents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    // Clean up any files written to PRIVATE_DOCUMENTS_DIR during tests
    await rm(PRIVATE_DOCUMENTS_DIR, { recursive: true, force: true }).catch(() => undefined)
  })

  describe('POST /api/documents', () => {
    it('returns 400 when no file is uploaded', async () => {
      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Driver License')

      expect(res.status).toBe(400)
      expect(mockCreateUserDocument).not.toHaveBeenCalled()
    })

    it('rejects a file whose bytes do not match PDF magic bytes', async () => {
      const notAPdf = Buffer.from('hello world, I am pretending to be a PDF')

      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Driver License')
        .attach('file', notAPdf, {
          filename: 'fake.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(400)
      expect(mockCreateUserDocument).not.toHaveBeenCalled()
    })

    it('uploads a valid PDF, saves metadata, and omits fileUrl from response', async () => {
      mockCreateUserDocument.mockResolvedValueOnce({
        id: 10,
        userId: 1,
        documentType: 'Driver License',
        documentSide: 'Front',
        fileUrl: 'secret-uuid.pdf',
        verificationStatus: 'Pending',
        expiryDate: '2028-05-01',
        uploadedAt: '2026-12-22T12:00:00.000Z',
      })

      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Driver License')
        .field('documentSide', 'Front')
        .field('expiryDate', '2028-05-01')
        .attach('file', FAKE_PDF, {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(201)
      expect(res.body.document).toMatchObject({
        id: 10,
        userId: 1,
        documentType: 'Driver License',
        documentSide: 'Front',
        verificationStatus: 'Pending',
        expiryDate: '2028-05-01',
      })
      // Ensure private storage key is never leaked to the client
      expect(res.body.document.fileUrl).toBeUndefined()
      expect(mockCreateUserDocument).toHaveBeenCalledTimes(1)
    })

    it('deletes the uploaded file if metadata validation fails', async () => {
      const filesBefore = await readdir(PRIVATE_DOCUMENTS_DIR).catch(() => [])

      const res = await request(app)
        .post('/api/documents')
        .field('documentType', '') // fails Zod validation
        .attach('file', FAKE_PDF, {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        })

      const filesAfter = await readdir(PRIVATE_DOCUMENTS_DIR).catch(() => [])

      expect(res.status).toBe(400)
      expect(filesAfter.length).toBe(filesBefore.length)
      expect(mockCreateUserDocument).not.toHaveBeenCalled()
    })

    it('deletes the uploaded file if the database insert throws', async () => {
      const filesBefore = await readdir(PRIVATE_DOCUMENTS_DIR).catch(() => [])
      mockCreateUserDocument.mockRejectedValueOnce(new Error('DB failure'))

      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Passport')
        .attach('file', FAKE_PDF, {
          filename: 'passport.pdf',
          contentType: 'application/pdf',
        })

      const filesAfter = await readdir(PRIVATE_DOCUMENTS_DIR).catch(() => [])

      expect(res.status).toBe(500)
      expect(filesAfter.length).toBe(filesBefore.length)
    })
  })

  describe('GET /api/documents/me', () => {
    it('returns the authenticated user documents without fileUrl', async () => {
      mockFindUserDocumentsByUserId.mockResolvedValueOnce([
        {
          id: 10,
          userId: 1,
          documentType: 'Driver License',
          documentSide: 'Front',
          fileUrl: 'secret-uuid.pdf',
          verificationStatus: 'Pending',
          expiryDate: '2028-05-01',
          uploadedAt: '2026-12-22T12:00:00.000Z',
        },
      ])

      const res = await request(app).get('/api/documents/me')

      expect(res.status).toBe(200)
      expect(mockFindUserDocumentsByUserId).toHaveBeenCalledWith(1)
      expect(res.body.documents).toHaveLength(1)
      expect(res.body.documents[0].fileUrl).toBeUndefined()
    })
  })
})