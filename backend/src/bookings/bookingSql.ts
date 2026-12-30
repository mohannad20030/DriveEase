export type BookingStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'Expired' | 'Completed'
export type ItemStatus = BookingStatus | 'Active'
export type BookingStep = 'approval' | 'payment' | 'handover' | 'return'
export type ReviewDecision = 'Approved' | 'Rejected'

export interface BookingItemDetails {
  id: number
  bookingId: number
  carId: number
  carName: string
  carImage: string | null
  startDate: string
  endDate: string
  dailyPriceSnapshot: number
  itemStatus: ItemStatus
  itemTotal: number | null
  location: {
    id: number
    bookingItemId: number
    pickupType: 'Office' | 'Delivery'
    pickupAddress: string | null
    deliveryAddress: string | null
    deliveryStatus: string
    scheduledTime: string | null
    deliveryFee: number
  } | null
  drivers: { id: number; driverUserId: number; fullName: string }[]
  review: { id: number; rating: number; comment: string | null } | null
}

export interface BookingDetails {
  id: number
  userId: number
  customerName: string
  customerEmail: string | null
  companyId: number | null
  companyName: string | null
  bookingStatus: BookingStatus
  totalAmount: number | null
  createdAt: Date
  holdExpiresAt: Date | null
  reviewedBy: number | null
  reviewedAt: Date | null
  adminNotes: string | null
  isPaid: boolean
  hasPendingPayment: boolean
  pendingPayment: { id: number; paymentMethod: string | null } | null
  items: BookingItemDetails[]
}

export interface BookingFilters {
  search?: string
  status?: BookingStatus
  step?: BookingStep
}

const CAR_IMAGE = `(
  SELECT image_url FROM car_images
  WHERE car_images.car_id = cars.id
  ORDER BY is_primary DESC, car_images.id
  LIMIT 1
)`

const LOCATION = `(
  SELECT json_build_object(
    'id', booking_locations.id,
    'bookingItemId', booking_locations.booking_item_id,
    'pickupType', booking_locations.pickup_type,
    'pickupAddress', booking_locations.pickup_address,
    'deliveryAddress', booking_locations.delivery_address,
    'deliveryStatus', booking_locations.delivery_status,
    'scheduledTime', booking_locations.scheduled_time,
    'deliveryFee', booking_locations.delivery_fee::float
  )
  FROM booking_locations
  WHERE booking_locations.booking_item_id = booking_items.id
)`

const DRIVERS = `(
  SELECT COALESCE(json_agg(
    json_build_object(
      'id', booking_drivers.id,
      'driverUserId', drivers.id,
      'fullName', drivers.full_name
    ) ORDER BY booking_drivers.id
  ), '[]'::json)
  FROM booking_drivers
  JOIN users AS drivers ON drivers.id = booking_drivers.driver_user_id
  WHERE booking_drivers.booking_item_id = booking_items.id
)`

const REVIEW = `(
  SELECT json_build_object('id', reviews.id, 'rating', reviews.rating, 'comment', reviews.comment)
  FROM reviews
  WHERE reviews.booking_item_id = booking_items.id
)`

const ITEMS = `(
  SELECT COALESCE(json_agg(
    json_build_object(
      'id', booking_items.id,
      'bookingId', booking_items.booking_id,
      'carId', cars.id,
      'carName', cars.brand || ' ' || cars.model,
      'carImage', ${CAR_IMAGE},
      'startDate', booking_items.start_date,
      'endDate', booking_items.end_date,
      'dailyPriceSnapshot', booking_items.daily_price_snapshot::float,
      'itemStatus', booking_items.item_status,
      'itemTotal', booking_items.item_total::float,
      'location', ${LOCATION},
      'drivers', ${DRIVERS},
      'review', ${REVIEW}
    ) ORDER BY booking_items.id
  ), '[]'::json)
  FROM booking_items
  JOIN cars ON cars.id = booking_items.car_id
  WHERE booking_items.booking_id = bookings.id
)`

const IS_PAID = `(
  EXISTS (SELECT 1 FROM payments WHERE payments.booking_id = bookings.id AND payment_status = 'Paid')
  OR EXISTS (SELECT 1 FROM invoices WHERE invoices.booking_id = bookings.id AND invoice_status = 'Paid')
)`

const HAS_PENDING_PAYMENT = `EXISTS (
  SELECT 1 FROM payments WHERE payments.booking_id = bookings.id AND payment_status = 'Pending'
)`

const PENDING_PAYMENT = `(
  SELECT json_build_object('id', payments.id, 'paymentMethod', payments.payment_method)
  FROM payments
  WHERE payments.booking_id = bookings.id AND payment_status = 'Pending'
  ORDER BY payments.id DESC
  LIMIT 1
)`

// SQL that checks if the booking has a car with this status.
const hasCar = (itemStatus: ItemStatus) => `EXISTS (
  SELECT 1 FROM booking_items
  WHERE booking_items.booking_id = bookings.id AND booking_items.item_status = '${itemStatus}'
)`

export const IS_AT_STEP: Record<BookingStep, string> = {
  approval: `bookings.booking_status = 'Pending'`,
  payment: `(bookings.booking_status = 'Approved' AND NOT ${IS_PAID})`,
  handover: `(bookings.booking_status = 'Approved' AND ${IS_PAID} AND ${hasCar('Approved')})`,
  return: `(bookings.booking_status = 'Approved' AND ${hasCar('Active')})`,
}

export const SELECT_BOOKINGS = `
  SELECT
    bookings.id,
    bookings.user_id AS "userId",
    users.full_name AS "customerName",
    user_credentials.email AS "customerEmail",
    bookings.company_id AS "companyId",
    companies.company_name AS "companyName",
    bookings.booking_status AS "bookingStatus",
    bookings.total_amount::float AS "totalAmount",
    bookings.created_at AS "createdAt",
    bookings.hold_expires_at AS "holdExpiresAt",
    bookings.reviewed_by AS "reviewedBy",
    bookings.reviewed_at AS "reviewedAt",
    bookings.admin_notes AS "adminNotes",
    ${IS_PAID} AS "isPaid",
    ${HAS_PENDING_PAYMENT} AS "hasPendingPayment",
    ${PENDING_PAYMENT} AS "pendingPayment",
    ${ITEMS} AS items
`

export const FROM_BOOKINGS = `
  FROM bookings
  JOIN users ON users.id = bookings.user_id
  LEFT JOIN user_credentials ON user_credentials.user_id = users.id
  LEFT JOIN companies ON companies.id = bookings.company_id
`

export const MATCHES_FILTERS = `
  WHERE (
      $1::text IS NULL
      OR users.full_name ILIKE $1
      OR companies.company_name ILIKE $1
      OR '#' || bookings.id ILIKE $1
      OR EXISTS (
        SELECT 1
        FROM booking_items
        JOIN cars ON cars.id = booking_items.car_id
        WHERE booking_items.booking_id = bookings.id
          AND cars.brand || ' ' || cars.model ILIKE $1
      )
    )
    AND ($2::text IS NULL OR bookings.booking_status = $2)
`

export const PENDING_FIRST = `bookings.booking_status <> 'Pending'`
