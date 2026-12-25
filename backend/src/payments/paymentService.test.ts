import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockClient, mockWithTransaction, mockNotify, mockLockBooking, mockFindOpen, mockInvoicePaid, mockInsertPayment, mockChangeInvoice } = vi.hoisted(() => {
  const query = vi.fn()
  return {
    mockClient: { query },
    mockWithTransaction: vi.fn(),
    mockNotify: vi.fn(),
    mockLockBooking: vi.fn(),
    mockFindOpen: vi.fn(),
    mockInvoicePaid: vi.fn(),
    mockInsertPayment: vi.fn(),
    mockChangeInvoice: vi.fn(),
  }
})

vi.mock('../db/database.js', () => ({ withTransaction: mockWithTransaction }))
vi.mock('../notifications/notificationService.js', () => ({ notify: mockNotify }))
vi.mock('../invoices/invoiceRepository.js', () => ({ lockBookingStatus: vi.fn() }))
vi.mock('./paymentRepository.js', () => ({
  changeInvoiceOfBooking: mockChangeInvoice,
  findBookingsToPay: vi.fn(),
  findOpenPaymentStatus: mockFindOpen,
  findPaymentById: vi.fn(),
  findPayments: vi.fn(),
  findPaymentsOfUser: vi.fn(),
  insertPayment: mockInsertPayment,
  invoiceIsPaid: mockInvoicePaid,
  lockBookingOfUser: mockLockBooking,
  updatePaymentStatus: vi.fn(),
}))

import { payBooking } from './paymentService.js'

describe('paymentService notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockWithTransaction.mockImplementation((work: (client: typeof mockClient) => Promise<unknown>) => work(mockClient))
    mockLockBooking.mockResolvedValue({ bookingStatus: 'Approved', totalAmount: 120 })
    mockFindOpen.mockResolvedValue(null)
    mockInvoicePaid.mockResolvedValue(false)
    mockInsertPayment.mockResolvedValue({ id: 50, bookingId: 100, paymentStatus: 'Paid' })
    mockNotify.mockResolvedValue(undefined)
  })

  it('notifies the booking customer only after a successful payment is recorded', async () => {
    await payBooking(7, { bookingId: 100, paymentMethod: 'Card' })

    expect(mockLockBooking).toHaveBeenCalledWith(mockClient, 100, 7)
    expect(mockInsertPayment).toHaveBeenCalledWith(mockClient, expect.objectContaining({
      bookingId: 100,
      paymentStatus: 'Paid',
    }))
    expect(mockNotify).toHaveBeenCalledTimes(1)
    expect(mockNotify).toHaveBeenCalledWith(
      7,
      'Payment recorded',
      'Your payment for booking #100 was recorded with status Paid.',
      mockClient,
    )
  })

  it('does not notify when payment recording fails', async () => {
    mockInsertPayment.mockRejectedValueOnce(new Error('payment insert failed'))

    await expect(payBooking(7, { bookingId: 100, paymentMethod: 'Card' })).rejects.toThrow('payment insert failed')

    expect(mockNotify).not.toHaveBeenCalled()
  })
})
