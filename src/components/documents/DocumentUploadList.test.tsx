import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DocumentUploadList, { type RequiredDocument } from './DocumentUploadList'

const REQUIRED: RequiredDocument[] = [
  { documentType: 'Passport', documentSide: null },
  { documentType: 'Driving License', documentSide: 'Front' },
  { documentType: 'Driving License', documentSide: 'Back' },
]

const PHOTO = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })
const onUpload = vi.fn()
const onFinished = vi.fn()

function openList(uploadedDocuments: Parameters<typeof DocumentUploadList>[0]['uploadedDocuments'] = []) {
  render(<DocumentUploadList requiredDocuments={REQUIRED} uploadedDocuments={uploadedDocuments} onUpload={onUpload} onFinished={onFinished} />)
}

function choose(label: string, file = PHOTO) {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } })
}

function confirmButton() {
  return screen.getByRole<HTMLButtonElement>('button', { name: /Confirm upload/ })
}

describe('DocumentUploadList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    onUpload.mockResolvedValue({})
  })

  afterEach(cleanup)

  it('sends all the chosen files with one button, and nothing before that', async () => {
    openList()
    expect(confirmButton().disabled).toBe(true)

    choose('Passport')
    choose('Driving License · Back')
    expect(onUpload).not.toHaveBeenCalled()

    fireEvent.click(confirmButton())

    await waitFor(() => expect(onFinished).toHaveBeenCalledWith(2))
    expect(onUpload).toHaveBeenCalledTimes(2)
    expect(onUpload).toHaveBeenCalledWith({ documentType: 'Driving License', documentSide: 'Back', file: PHOTO })
    expect(confirmButton().disabled).toBe(true)
  })

  it('locks a document that is waiting or approved, but not a rejected one', () => {
    openList([
      { documentType: 'Passport', verificationStatus: 'Approved' },
      { documentType: 'Driving License', documentSide: 'Front', verificationStatus: 'Pending' },
      { documentType: 'Driving License', documentSide: 'Back', verificationStatus: 'Rejected', reviewNotes: 'Too dark' },
    ])

    expect(screen.queryByRole('button', { name: 'Upload Passport' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Upload Driving License · Front' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Upload Driving License · Back' })).toBeTruthy()
    expect(screen.getByText('Too dark')).toBeTruthy()
  })

  it('refuses a wrong file, and keeps a file that could not be sent', async () => {
    openList()
    choose('Passport', new File(['text'], 'notes.txt', { type: 'text/plain' }))
    expect(screen.getByText('Upload a JPG, PNG, WEBP or PDF file.')).toBeTruthy()
    expect(confirmButton().disabled).toBe(true)

    onUpload.mockRejectedValueOnce(new Error('No connection.'))
    choose('Passport')
    choose('Driving License · Front')
    fireEvent.click(confirmButton())

    await waitFor(() => expect(onFinished).toHaveBeenCalledWith(1))
    expect(screen.getByText('No connection.')).toBeTruthy()
    expect(confirmButton().textContent).toBe('Confirm upload (1)')
  })
})
