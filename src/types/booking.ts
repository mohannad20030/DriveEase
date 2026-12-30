export type BookingStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'Expired' | 'Completed'
export type ItemStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'Expired' | 'Active' | 'Completed'
export type BookingStep = 'approval' | 'payment' | 'handover' | 'return'
export type PickupType = 'Office' | 'Delivery'
export type DeliveryStatus =
  | 'Pending'
  | 'Scheduled'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Picked Up'
  | 'Returned'
  | 'Cancelled'

export interface BookingLocation {
  id: number
  bookingItemId: number
  pickupType: PickupType
  pickupAddress: string | null
  deliveryAddress: string | null
  deliveryStatus: DeliveryStatus
  scheduledTime: string | null
  deliveryFee: number
}

export interface BookingDriver {
  id: number
  driverUserId: number
  fullName: string
}

export interface BookingItem {
  id: number
  bookingId: number
  carId: number
  carName: string
  carImage: string | null
  startDate: string
  endDate: string
  dailyPriceSnapshot: number
  itemStatus: ItemStatus
  itemTotal: number
  location: BookingLocation | null
  drivers: BookingDriver[]
  review: { id: number; rating: number; comment: string | null } | null
}

export interface Booking {
  id: number
  userId: number
  customerName: string
  customerEmail: string
  companyId: number | null
  companyName: string | null
  bookingStatus: BookingStatus
  totalAmount: number
  createdAt: string
  holdExpiresAt: string | null
  reviewedBy: number | null
  reviewedAt: string | null
  adminNotes: string | null
  items: BookingItem[]
  isPaid: boolean
  hasPendingPayment?: boolean
  pendingPayment?: { id: number; paymentMethod: string | null } | null
}

export interface BookingItemInput {
  carId: number
  startDate: string
  endDate: string
  pickupType: PickupType
  deliveryAddress?: string
  driverUserIds: number[]
}

export interface CreateBookingInput {
  items: BookingItemInput[]
}

export interface ReviewBookingInput {
  decision: 'Approved' | 'Rejected'
  notes?: string
}

export interface DeliveryRow extends BookingLocation {
  itemStatus: 'Approved' | 'Active' | 'Completed'
  isPaid: boolean
  bookingId: number
  carName: string
  customerName: string
  startDate: string
  endDate: string
}

export interface DraftItem {
  key: string
  carId: number
  carName: string
  carImage: string | null
  dailyPrice: number
  weeklyPrice: number | null
  monthlyPrice: number | null
  startDate: string
  endDate: string
  pickupType: PickupType
  deliveryAddress: string
  driverUserIds: number[]
}
