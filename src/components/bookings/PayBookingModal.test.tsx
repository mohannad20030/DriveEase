import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { payBooking } from '../../api/paymentApi'
import PayBookingModal from './PayBookingModal'

vi.mock('../../api/paymentApi', () => ({ payBooking: vi.fn() }))

const onPaid = vi.fn()

function openWindow() {
  render(<PayBookingModal booking={{ id: 12, totalAmount: 100 }} onClose={vi.fn()} onPaid={onPaid} />)
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(new RegExp(label)), { target: { value } })
}

describe('PayBookingModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(payBooking).mockResolvedValue({} as never)
  })

  afterEach(cleanup)

  it('does not pay when the card details are missing', () => {
    openWindow()

    fireEvent.click(screen.getByRole('button', { name: /^Pay/ }))

    expect(screen.getByText('Enter the 16 digits of the card.')).toBeTruthy()
    expect(payBooking).not.toHaveBeenCalled()
  })

  it('pays with a correct card, and never sends the card details', async () => {
    openWindow()
    type('Card number', '4242424242424242')
    type('Name on card', 'Sara Haddad')
    type('Expiry date', '1299')
    type('CVV', '123')

    fireEvent.click(screen.getByRole('button', { name: /^Pay/ }))

    await waitFor(() => expect(onPaid).toHaveBeenCalled())
    expect(payBooking).toHaveBeenCalledWith({ bookingId: 12, paymentMethod: 'Card' })
  })

  it('does not ask for a card when the customer pays with cash', async () => {
    openWindow()
    fireEvent.click(screen.getByLabelText(/Cash on pickup/))
    expect(screen.queryByLabelText(/Card number/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment method' }))

    await waitFor(() => expect(onPaid).toHaveBeenCalled())
  })

  it('asks for the reference of a bank transfer, then sends it', async () => {
    openWindow()
    fireEvent.click(screen.getByLabelText(/Bank transfer/))
    const confirmButton = screen.getByRole('button', { name: 'Confirm payment method' })

    fireEvent.click(confirmButton)
    expect(screen.getByText('Enter the transfer reference.')).toBeTruthy()

    type('Transfer reference', 'TRF 1')
    fireEvent.click(confirmButton)
    expect(screen.getByText('Use 6 to 30 letters, numbers or dashes.')).toBeTruthy()
    expect(payBooking).not.toHaveBeenCalled()

    type('Transfer reference', 'TRF-123456')
    fireEvent.click(confirmButton)
    await waitFor(() => expect(onPaid).toHaveBeenCalled())
    expect(payBooking).toHaveBeenCalledWith({
      bookingId: 12,
      paymentMethod: 'Bank transfer',
      transferReference: 'TRF-123456',
    })
  })
})
