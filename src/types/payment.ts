export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded'
export type PaymentMethod = 'Card' | 'Cash on pickup' | 'Bank transfer'

export interface Payment {
  id: number
  bookingId: number
  customerName: string
  amount: number
  paymentMethod: PaymentMethod | null
  paymentStatus: PaymentStatus
  transactionReference: string | null
  createdAt: string
}

export interface BookingToPay {
  bookingId: number
  cars: string
  startDate: string
  totalAmount: number
}

export interface CreatePaymentInput {
  bookingId: number
  paymentMethod: PaymentMethod
  transferReference?: string
}
