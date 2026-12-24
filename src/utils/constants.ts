import type { AccountStatus } from '../types/user'
import type { BookingStatus, DeliveryStatus, ItemStatus, PickupType } from '../types/booking'
import type { CarStatus } from '../types/car'
import type { MaintenanceStatus } from '../types/maintenance'
import type { PaymentMethod, PaymentStatus } from '../types/payment'
import type { InvoiceStatus } from '../types/invoice'
import type { ReviewDecision, VerificationStatus } from '../types/document'
import type { MembershipStatus } from '../types/company'

export const APP_NAME = 'DriveEase'

export const ACCOUNT_STATUSES: AccountStatus[] = ['Pending', 'Active', 'Suspended', 'Deactivated']
export const CAR_STATUSES: CarStatus[] = ['Active', 'Inactive', 'Under Maintenance', 'Retired']
export const BOOKING_STATUSES: BookingStatus[] = ['Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Completed']
export const ITEM_STATUSES: ItemStatus[] = ['Pending', 'Approved', 'Rejected', 'Cancelled', 'Expired', 'Active', 'Completed']
export const DELIVERY_STATUSES: DeliveryStatus[] = [
  'Pending',
  'Scheduled',
  'Out for Delivery',
  'Delivered',
  'Picked Up',
  'Returned',
  'Cancelled',
]
export const STATUSES_BY_PICKUP_TYPE: Record<PickupType, DeliveryStatus[]> = {
  Office: ['Pending', 'Scheduled', 'Picked Up', 'Returned', 'Cancelled'],
  Delivery: ['Pending', 'Scheduled', 'Out for Delivery', 'Delivered', 'Returned', 'Cancelled'],
}
export const MAINTENANCE_STATUSES: MaintenanceStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled']
export const PAYMENT_STATUSES: PaymentStatus[] = ['Pending', 'Paid', 'Failed', 'Refunded']
export const PAYMENT_METHODS: PaymentMethod[] = ['Card', 'Cash on pickup', 'Bank transfer']
export const INVOICE_STATUSES: InvoiceStatus[] = ['Unpaid', 'Paid', 'Cancelled']
export const VERIFICATION_STATUSES: VerificationStatus[] = ['Pending', 'Approved', 'Rejected', 'Resubmission Required']
export const REVIEW_DECISIONS: ReviewDecision[] = ['Approved', 'Rejected', 'Resubmission Required']
export const MEMBERSHIP_STATUSES: MembershipStatus[] = ['Pending', 'Active', 'Rejected', 'Removed']

export const TRANSMISSIONS = ['Automatic', 'Manual']
export const FUEL_TYPES = ['Petrol', 'Diesel', 'Hybrid', 'Electric']

export const COMPANY_DOCUMENT_TYPES = ['Commercial Registration', 'Tax Certificate', 'Authorization Letter', 'Other']

/** Statuses during which a booked car is held and cannot be booked by anyone else. */
export const HOLD_HOURS = 24
export const DELIVERY_FEE = 25
export const PAGE_SIZE = 9
export const TABLE_PAGE_SIZE = 10

export const HERO_IMAGE =
  'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=2200&q=85'
export const BRAND_IMAGE =
  'https://images.unsplash.com/photo-1503736334956-4c8f8e92946d?auto=format&fit=crop&w=2200&q=85'

export const CATEGORY_IMAGES: Record<string, string> = {
  Economy: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
  Sports: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
  Supercar: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1000&q=85',
  Luxury:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Rolls-Royce_Phantom%2C_Geneva_International_Motor_Show_2018%2C_Le_Grand-Saconnex_%281X7A1220%29.jpg/1280px-Rolls-Royce_Phantom%2C_Geneva_International_Motor_Show_2018%2C_Le_Grand-Saconnex_%281X7A1220%29.jpg',
  SUV: 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
  Electric: 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1000&q=85',
}
export const FALLBACK_CAR_IMAGE = CATEGORY_IMAGES.Supercar
