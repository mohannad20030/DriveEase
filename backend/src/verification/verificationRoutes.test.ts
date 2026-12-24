import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({
  user: { id: 1, role: 'Customer', accountStatus: 'Active' },
}))

// Mock auth so we can test routes without generating real JWTs / hitting users table
vi.mock('../middleware/auth.js', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { ...authState.user }
    next()
  },
  optionalAuthenticate: (_req: any, _res: any, next: any) => next(),
}))

// Mock the repository so tests don't require a live Postgres connection
const mockCreateUserDocument = vi.fn()
const mockFindUserDocumentsByUserId = vi.fn()
const mockIsCompanyManager = vi.fn()
const mockCreateCompanyDocument = vi.fn()
const mockFindCompanyDocumentsByCompanyId = vi.fn()
const mockFindUserDocumentFile = vi.fn()
const mockFindCompanyDocumentFile = vi.fn()

vi.mock('./verificationRepository.js', () => ({
  createUserDocument: (...args: unknown[]) => mockCreateUserDocument(...args),
  findUserDocumentsByUserId: (...args: unknown[]) => mockFindUserDocumentsByUserId(...args),
  isCompanyManager: (...args: unknown[]) => mockIsCompanyManager(...args),
  createCompanyDocument: (...args: unknown[]) => mockCreateCompanyDocument(...args),
  findCompanyDocumentsByCompanyId: (...args: unknown[]) =>
    mockFindCompanyDocumentsByCompanyId(...args),
  findUserDocumentFile: (...args: unknown[]) => mockFindUserDocumentFile(...args),
  findCompanyDocumentFile: (...args: unknown[]) => mockFindCompanyDocumentFile(...args),
}))

import { app } from '../app.js'

// Minimal valid PDF header bytes so magic-byte validation passes
const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF')

describe('/api/documents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.user = { id: 1, role: 'Customer', accountStatus: 'Active' }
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

    it('uploads a valid PDF, and saves the file in the database', async () => {
      mockCreateUserDocument.mockResolvedValueOnce({
        id: 10,
        userId: 1,
        documentType: 'Driver License',
        documentSide: 'Front',
        hasFile: true,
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
      expect(res.body.document.hasFile).toBe(true)
      expect(mockCreateUserDocument).toHaveBeenCalledWith({
        userId: 1,
        documentType: 'Driver License',
        documentSide: 'Front',
        expiryDate: '2028-05-01',
        file: { data: FAKE_PDF, mimeType: 'application/pdf' },
      })
    })

    it('saves nothing if the document details are not valid', async () => {
      const res = await request(app)
        .post('/api/documents')
        .field('documentType', '') // fails Zod validation
        .attach('file', FAKE_PDF, {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(400)
      expect(mockCreateUserDocument).not.toHaveBeenCalled()
    })

    it('refuses a driving license without an expiry date', async () => {
      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Driving License')
        .field('documentSide', 'Front')
        .attach('file', FAKE_PDF, { filename: 'license.pdf', contentType: 'application/pdf' })

      expect(res.status).toBe(400)
      expect(res.body.details).toEqual({ expiryDate: 'Enter the expiry date of your driving license.' })
      expect(mockCreateUserDocument).not.toHaveBeenCalled()
    })

    it('returns 500 when the database fails', async () => {
      mockCreateUserDocument.mockRejectedValueOnce(new Error('DB failure'))

      const res = await request(app)
        .post('/api/documents')
        .field('documentType', 'Passport')
        .attach('file', FAKE_PDF, {
          filename: 'passport.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(500)
    })
  })

  describe('GET /api/documents/me', () => {
    it('returns the authenticated user documents', async () => {
      mockFindUserDocumentsByUserId.mockResolvedValueOnce([
        {
          id: 10,
          userId: 1,
          documentType: 'Driver License',
          documentSide: 'Front',
        hasFile: true,
          verificationStatus: 'Pending',
          expiryDate: '2028-05-01',
          uploadedAt: '2026-12-22T12:00:00.000Z',
        },
      ])

      const res = await request(app).get('/api/documents/me')

      expect(res.status).toBe(200)
      expect(mockFindUserDocumentsByUserId).toHaveBeenCalledWith(1)
      expect(res.body.documents).toHaveLength(1)
      expect(res.body.documents[0].hasFile).toBe(true)
    })
  })

  describe('POST /api/companies/:id/documents', () => {
    it('returns 400 for an invalid company id', async () => {
      const res = await request(app)
        .post('/api/companies/not-a-number/documents')
        .field('documentType', 'Commercial Registry')
        .attach('file', FAKE_PDF, {
          filename: 'reg.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(400)
      expect(mockIsCompanyManager).not.toHaveBeenCalled()
      expect(mockCreateCompanyDocument).not.toHaveBeenCalled()
    })

    it('returns 403 when user is not a company manager', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(false)

      const res = await request(app)
        .post('/api/companies/5/documents')
        .field('documentType', 'Commercial Registry')
        .attach('file', FAKE_PDF, {
          filename: 'reg.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(403)
      expect(mockCreateCompanyDocument).not.toHaveBeenCalled()
    })

    it('allows a company manager to upload a PDF', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(true)
      mockCreateCompanyDocument.mockResolvedValueOnce({
        id: 22,
        companyId: 5,
        documentType: 'Commercial Registry',
        hasFile: true,
        verificationStatus: 'Pending',
        uploadedAt: '2026-12-22T12:00:00.000Z',
      })

      const res = await request(app)
        .post('/api/companies/5/documents')
        .field('documentType', 'Commercial Registry')
        .attach('file', FAKE_PDF, {
          filename: 'reg.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(201)
      expect(mockIsCompanyManager).toHaveBeenCalledWith(5, 1, 'Customer')
      expect(res.body.document).toMatchObject({
        id: 22,
        companyId: 5,
        documentType: 'Commercial Registry',
        verificationStatus: 'Pending',
      })
      expect(res.body.document.hasFile).toBe(true)
    })

    it('returns 500 when the company document cannot be saved', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(true)
      mockCreateCompanyDocument.mockRejectedValueOnce(new Error('DB failure'))

      const res = await request(app)
        .post('/api/companies/5/documents')
        .field('documentType', 'Tax Certificate')
        .attach('file', FAKE_PDF, {
          filename: 'tax.pdf',
          contentType: 'application/pdf',
        })

      expect(res.status).toBe(500)
    })
  })

  describe('GET /api/companies/:id/documents', () => {
    it('returns 403 when user is not a company manager', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(false)

      const res = await request(app).get('/api/companies/5/documents')

      expect(res.status).toBe(403)
      expect(mockFindCompanyDocumentsByCompanyId).not.toHaveBeenCalled()
    })

    it('returns company documents for an authorized user or Admin', async () => {
      authState.user = { id: 99, role: 'Admin', accountStatus: 'Active' }
      mockIsCompanyManager.mockResolvedValueOnce(true)
      mockFindCompanyDocumentsByCompanyId.mockResolvedValueOnce([
        {
          id: 22,
          companyId: 5,
          documentType: 'Commercial Registry',
        hasFile: true,
          verificationStatus: 'Pending',
          uploadedAt: '2026-12-22T12:00:00.000Z',
        },
      ])

      const res = await request(app).get('/api/companies/5/documents')

      expect(res.status).toBe(200)
      expect(mockIsCompanyManager).toHaveBeenCalledWith(5, 99, 'Admin')
      expect(res.body.documents).toHaveLength(1)
      expect(res.body.documents[0].hasFile).toBe(true)
    })
  })

  describe('opening a personal document', () => {
    const savedFile = { userId: 1, data: FAKE_PDF, mimeType: 'application/pdf' }

    it('sends the file to its owner, and tells the browser not to store it', async () => {
      mockFindUserDocumentFile.mockResolvedValueOnce(savedFile)

      const res = await request(app).get('/api/documents/10/file')

      expect(res.status).toBe(200)
      expect(res.headers['content-type']).toBe('application/pdf')
      expect(res.headers['cache-control']).toBe('private, no-store')
      expect(res.body).toEqual(FAKE_PDF)
    })

    it('sends the file to an admin', async () => {
      authState.user = { id: 99, role: 'Admin', accountStatus: 'Active' }
      mockFindUserDocumentFile.mockResolvedValueOnce(savedFile)

      expect((await request(app).get('/api/documents/10/file')).status).toBe(200)
    })

    it('hides the file from another customer', async () => {
      authState.user = { id: 2, role: 'Customer', accountStatus: 'Active' }
      mockFindUserDocumentFile.mockResolvedValueOnce(savedFile)

      const res = await request(app).get('/api/documents/10/file')

      expect(res.status).toBe(404)
      expect(res.body).toEqual({ error: 'Document file not found.' })
    })

    it('answers 404 when there is no file', async () => {
      mockFindUserDocumentFile.mockResolvedValueOnce(null)

      expect((await request(app).get('/api/documents/10/file')).status).toBe(404)
    })
  })

  describe('opening a company document', () => {
    it('sends the file to the company manager', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(true)
      mockFindCompanyDocumentFile.mockResolvedValueOnce({ data: FAKE_PDF, mimeType: 'application/pdf' })

      const res = await request(app).get('/api/companies/5/documents/22/file')

      expect(res.status).toBe(200)
      expect(mockFindCompanyDocumentFile).toHaveBeenCalledWith(5, 22)
    })

    it('returns 403 for anyone else', async () => {
      mockIsCompanyManager.mockResolvedValueOnce(false)

      const res = await request(app).get('/api/companies/5/documents/22/file')

      expect(res.status).toBe(403)
      expect(mockFindCompanyDocumentFile).not.toHaveBeenCalled()
    })
  })
})
