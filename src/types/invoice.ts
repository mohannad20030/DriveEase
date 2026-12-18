export type InvoiceStatus = 'Unpaid' | 'Paid' | 'Cancelled'

export interface Invoice {
  id: number
  bookingId: number
  customerName: string
  invoiceNumber: string
  totalAmount: number
  issueDate: string
  invoiceStatus: InvoiceStatus
}
