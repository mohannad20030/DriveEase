import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockClient, mockWithTransaction, mockNotify, mockGenerateInvoice, mockLockBooking, mockSaveReview, mockFindBooking, mockFindUnavailable, mockRememberActor, mockFindItemBooking, mockFindItemStatus, mockUpdateItemStatus, mockCompleteBooking } = vi.hoisted(() => {
  const query = vi.fn()
  return {
    mockClient: { query },
    mockWithTransaction: vi.fn(),
    mockNotify: vi.fn(),
    mockGenerateInvoice: vi.fn(),
    mockLockBooking: vi.fn(),
    mockSaveReview: vi.fn(),
    mockFindBooking: vi.fn(),
    mockFindUnavailable: vi.fn(),
    mockRememberActor: vi.fn(),
    mockFindItemBooking: vi.fn(),
    mockFindItemStatus: vi.fn(),
    mockUpdateItemStatus: vi.fn(),
    mockCompleteBooking: vi.fn(),
  }
})

vi.mock('../db/database.js', () => ({ withTransaction: mockWithTransaction }))
vi.mock('../notifications/notificationService.js', () => ({ notify: mockNotify }))
vi.mock('../invoices/invoiceService.js', () => ({ generateInvoice: mockGenerateInvoice }))
vi.mock('./bookingReviewRepository.js', () => ({
  completeBookingWhenAllCarsAreBack: mockCompleteBooking,
  findBookingById: mockFindBooking,
  findBookingIdOfItem: mockFindItemBooking,
  findBookings: vi.fn(),
  findItemStatus: mockFindItemStatus,
  findUnavailableCars: mockFindUnavailable,
  isDriverOfBooking: vi.fn(),
  lockBooking: mockLockBooking,
  markCarAsHandedOver: vi.fn(),
  markCarAsReturned: vi.fn(),
  rememberWhoChangesTheStatus: mockRememberActor,
  saveReview: mockSaveReview,
  updateItemStatus: mockUpdateItemStatus,
}))

import { changeItemStatus, reviewBooking } from './bookingReviewService.js'

describe('bookingReviewService notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWithTransaction.mockImplementation((work: (client: typeof mockClient) => Promise<unknown>) => work(mockClient))
    mockFindBooking.mockResolvedValue({ id: 100, userId: 7, bookingStatus: 'Approved', items: [] })
    mockLockBooking.mockResolvedValue({ userId: 7, bookingStatus: 'Pending', holdIsOver: false })
    mockFindUnavailable.mockResolvedValue([])
    mockNotify.mockResolvedValue(undefined)
  })

  it.each([
    { decision: 'Approved' as const, title: 'Booking approved', message: 'Your booking #100 has been approved.' },
    { decision: 'Rejected' as const, title: 'Booking rejected', message: 'Your booking #100 has been rejected.' },
  ])('notifies the booking creator when an admin marks it $decision', async ({ decision, title, message }) => {
    await reviewBooking(100, 1, { decision, notes: null })

    expect(mockNotify).toHaveBeenCalledTimes(1)
    expect(mockNotify).toHaveBeenCalledWith(7, title, message, mockClient)
  })

  it('notifies the booking creator when all booking items are completed', async () => {
    mockFindItemBooking.mockResolvedValue(100)
    mockFindItemStatus.mockResolvedValue('Active')
    mockCompleteBooking.mockResolvedValue(7)

    await changeItemStatus(200, 1, 'Completed')

    expect(mockNotify).toHaveBeenCalledTimes(1)
    expect(mockNotify).toHaveBeenCalledWith(
      7,
      'Booking completed',
      'Your booking #100 has been completed.',
      mockClient,
    )
  })
})
