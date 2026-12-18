import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import {
  carConflict,
  carName,
  currentUser,
  db,
  expireHolds,
  includesText,
  isUserVerified,
  log,
  nextId,
  notify,
  now,
  paginate,
  requireAdmin,
  save,
  type MockDb,
} from './mockDb'
import type { Paginated } from '../types/api'
import type {
  Booking,
  BookingStatus,
  CreateBookingInput,
  DeliveryRow,
  DeliveryStatus,
  ItemStatus,
  ReviewBookingInput,
} from '../types/booking'
import { calculateRentalPrice, rangesOverlap } from '../utils/calculateRentalPrice'
import { HOLD_HOURS } from '../utils/constants'

type RawBooking = MockDb['bookings'][number]

function enrich(b: RawBooking): Booking {
  const d = db()
  const user = d.users.find((u) => u.id === b.userId)
  return {
    ...b,
    customerName: user?.fullName ?? 'Unknown',
    customerEmail: user?.email ?? '',
    companyName: d.companies.find((c) => c.id === b.companyId)?.companyName ?? null,
    isPaid: d.payments.some((p) => p.bookingId === b.id && p.paymentStatus === 'Paid'),
  }
}

export interface BookingQuery {
  page?: number
  limit?: number
  status?: BookingStatus | ''
  search?: string
}

export function createBooking(input: CreateBookingInput): Promise<Booking> {
  if (USE_MOCKS)
    return mock(() => {
      expireHolds()
      const user = currentUser()!
      const d = db()
      if (user.role !== 'Customer') throw new ApiError(403, 'Only customers can make bookings.')
      if (!isUserVerified(user.id)) {
        throw new ApiError(403, 'Your documents must be verified before you can book. Upload them from Documents.')
      }
      if (!input.items.length) throw new ApiError(400, 'Add at least one car to your booking.')

      const company = d.companies.find((c) => c.managerUserId === user.id)
      const allowedDrivers = new Set<number>([user.id])
      if (company) {
        d.members.filter((m) => m.companyId === company.id && m.membershipStatus === 'Active').forEach((m) => allowedDrivers.add(m.userId))
      }

      input.items.forEach((item, index) => {
        const label = `${carName(item.carId)} (car ${index + 1})`
        const conflict = carConflict(item.carId, item.startDate, item.endDate)
        if (conflict) throw new ApiError(409, `${label}: ${conflict}`)
        const clash = input.items.some(
          (other, j) => j !== index && other.carId === item.carId && rangesOverlap(other.startDate, other.endDate, item.startDate, item.endDate),
        )
        if (clash) throw new ApiError(409, `${label}: you added the same car twice for overlapping dates.`)
        if (item.pickupType === 'Delivery' && !item.deliveryAddress?.trim()) {
          throw new ApiError(400, `${label}: enter a delivery address.`)
        }
        if (!item.driverUserIds.length) throw new ApiError(400, `${label}: assign at least one driver.`)
        for (const driverId of item.driverUserIds) {
          if (!allowedDrivers.has(driverId)) throw new ApiError(403, `${label}: this driver is not part of your company.`)
          if (!isUserVerified(driverId)) {
            const name = d.users.find((u) => u.id === driverId)?.fullName ?? 'A driver'
            throw new ApiError(403, `${label}: ${name} is not verified yet and can’t drive.`)
          }
        }
      })

      const bookingId = nextId()
      const items = input.items.map((item) => {
        const car = d.cars.find((c) => c.id === item.carId)!
        const price = calculateRentalPrice(car, item.startDate, item.endDate, item.pickupType === 'Delivery')
        const itemId = nextId()
        return {
          id: itemId,
          bookingId,
          carId: car.id,
          carName: `${car.brand} ${car.model}`,
          carImage: car.images.find((i) => i.isPrimary)?.imageUrl ?? car.images[0]?.imageUrl ?? null,
          startDate: item.startDate,
          endDate: item.endDate,
          dailyPriceSnapshot: car.dailyPrice,
          itemStatus: 'Pending' as ItemStatus,
          itemTotal: price.total,
          location: {
            id: nextId(),
            bookingItemId: itemId,
            pickupType: item.pickupType,
            pickupAddress: item.pickupType === 'Office' ? 'DriveEase HQ, Beirut' : null,
            deliveryAddress: item.pickupType === 'Delivery' ? item.deliveryAddress!.trim() : null,
            deliveryStatus: 'Pending' as DeliveryStatus,
            scheduledTime: null,
            deliveryFee: price.deliveryFee,
          },
          drivers: item.driverUserIds.map((id) => ({
            id: nextId(),
            driverUserId: id,
            fullName: d.users.find((u) => u.id === id)!.fullName,
          })),
        }
      })

      const booking: RawBooking = {
        id: bookingId,
        userId: user.id,
        companyId: company?.id ?? null,
        bookingStatus: 'Pending',
        totalAmount: Math.round(items.reduce((sum, i) => sum + i.itemTotal, 0) * 100) / 100,
        createdAt: now(),
        holdExpiresAt: new Date(Date.now() + HOLD_HOURS * 3600_000).toISOString(),
        reviewedBy: null,
        reviewedAt: null,
        adminNotes: null,
        items,
      }
      d.bookings.unshift(booking)
      notify(user.id, 'Booking submitted', `Booking #${booking.id} is waiting for approval. Your cars are held for ${HOLD_HOURS} hours.`)
      d.users.filter((u) => u.role === 'Admin').forEach((a) => notify(a.id, 'New booking request', `${user.fullName} requested booking #${booking.id}.`))
      log(user.id, 'Created booking', 'bookings', booking.id)
      save()
      return enrich(booking)
    }, 500)
  return apiRequest('/bookings', { method: 'POST', body: input })
}

export function getMyBookings(query: BookingQuery = {}): Promise<Paginated<Booking>> {
  if (USE_MOCKS)
    return mock(() => {
      expireHolds()
      const user = currentUser()!
      const rows = db()
        .bookings.filter((b) => b.userId === user.id)
        .filter((b) => !query.status || b.bookingStatus === query.status)
        .map(enrich)
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/bookings/me', { query: { ...query } })
}

export function getBooking(id: number): Promise<Booking> {
  if (USE_MOCKS)
    return mock(() => {
      expireHolds()
      const user = currentUser()!
      const booking = db().bookings.find((b) => b.id === id)
      if (!booking || (user.role !== 'Admin' && booking.userId !== user.id)) throw new ApiError(404, 'Booking not found.')
      return enrich(booking)
    })
  return apiRequest(`/bookings/${id}`)
}

export function cancelBooking(id: number): Promise<Booking> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      const booking = db().bookings.find((b) => b.id === id && b.userId === user.id)
      if (!booking) throw new ApiError(404, 'Booking not found.')
      if (booking.bookingStatus !== 'Pending' && booking.bookingStatus !== 'Approved') {
        throw new ApiError(400, `A ${booking.bookingStatus.toLowerCase()} booking can’t be cancelled.`)
      }
      if (booking.items.some((i) => i.itemStatus === 'Active')) {
        throw new ApiError(400, 'A car from this booking is already on the road. Contact us to end the rental.')
      }
      booking.bookingStatus = 'Cancelled'
      booking.items.forEach((i) => {
        i.itemStatus = 'Cancelled'
        if (i.location) i.location.deliveryStatus = 'Cancelled'
      })
      const invoice = db().invoices.find((inv) => inv.bookingId === id && inv.invoiceStatus === 'Unpaid')
      if (invoice) invoice.invoiceStatus = 'Cancelled'
      notify(user.id, 'Booking cancelled', `Booking #${id} was cancelled and its cars were released.`)
      log(user.id, 'Cancelled booking', 'bookings', id)
      save()
      return enrich(booking)
    })
  return apiRequest(`/bookings/${id}/cancel`, { method: 'PATCH' })
}

export function listAllBookings(query: BookingQuery): Promise<Paginated<Booking>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      expireHolds()
      const rows = db()
        .bookings.map(enrich)
        .filter((b) => !query.status || b.bookingStatus === query.status)
        .filter((b) => includesText([b.customerName, b.customerEmail, b.companyName, String(b.id), ...b.items.map((i) => i.carName)], query.search))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/bookings', { query: { ...query } })
}

export function reviewBooking(id: number, input: ReviewBookingInput): Promise<Booking> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      expireHolds()
      const d = db()
      const booking = d.bookings.find((b) => b.id === id)
      if (!booking) throw new ApiError(404, 'Booking not found.')
      if (booking.bookingStatus !== 'Pending') {
        throw new ApiError(400, `This booking is already ${booking.bookingStatus.toLowerCase()}.`)
      }
      if (input.decision === 'Rejected' && !input.notes?.trim()) {
        throw new ApiError(400, 'Tell the customer why the booking was rejected.', { notes: 'Required when rejecting.' })
      }
      if (input.decision === 'Approved') {
        for (const item of booking.items) {
          const conflict = carConflict(item.carId, item.startDate, item.endDate, booking.id)
          if (conflict) throw new ApiError(409, `${item.carName}: ${conflict}`)
        }
      }
      booking.bookingStatus = input.decision
      booking.items.forEach((i) => {
        i.itemStatus = input.decision
        if (input.decision === 'Rejected' && i.location) i.location.deliveryStatus = 'Cancelled'
      })
      booking.reviewedBy = admin.id
      booking.reviewedAt = now()
      booking.adminNotes = input.notes?.trim() || null
      booking.holdExpiresAt = null
      if (input.decision === 'Approved') {
        const count = d.invoices.length + 1
        d.invoices.push({
          id: nextId(),
          bookingId: booking.id,
          invoiceNumber: `INV-${new Date().getFullYear()}-${String(count).padStart(4, '0')}`,
          totalAmount: booking.totalAmount,
          issueDate: now(),
          invoiceStatus: 'Unpaid',
        })
      }
      notify(
        booking.userId,
        `Booking ${input.decision.toLowerCase()}`,
        input.decision === 'Approved'
          ? `Booking #${booking.id} was approved. You can now pay for it from Payments.`
          : `Booking #${booking.id} was rejected: ${input.notes}`,
      )
      log(admin.id, `${input.decision} booking`, 'bookings', booking.id)
      save()
      return enrich(booking)
    })
  return apiRequest(`/bookings/${id}/review`, { method: 'PATCH', body: input })
}

/** Admin moves a car through the rental: Approved → Active (handed over) → Completed (returned). */
export function updateItemStatus(itemId: number, itemStatus: ItemStatus): Promise<Booking> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const booking = db().bookings.find((b) => b.items.some((i) => i.id === itemId))
      if (!booking) throw new ApiError(404, 'Booking item not found.')
      const item = booking.items.find((i) => i.id === itemId)!
      item.itemStatus = itemStatus
      if (booking.items.every((i) => ['Completed', 'Cancelled', 'Rejected'].includes(i.itemStatus)) && booking.items.some((i) => i.itemStatus === 'Completed')) {
        booking.bookingStatus = 'Completed'
        notify(booking.userId, 'Rental completed', `Thanks for driving with us! Booking #${booking.id} is complete.`)
      }
      log(admin.id, `Set ${item.carName} to ${itemStatus}`, 'booking_items', item.id)
      save()
      return enrich(booking)
    })
  return apiRequest(`/bookings/items/${itemId}/status`, { method: 'PATCH', body: { itemStatus } })
}

export interface DeliveryQuery {
  page?: number
  limit?: number
  status?: DeliveryStatus | ''
  pickupType?: 'Office' | 'Delivery' | ''
}

export function listDeliveries(query: DeliveryQuery): Promise<Paginated<DeliveryRow>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const d = db()
      const rows: DeliveryRow[] = d.bookings
        .filter((b) => b.bookingStatus !== 'Rejected' && b.bookingStatus !== 'Expired')
        .flatMap((b) =>
          b.items
            .filter((i) => i.location)
            .map((i) => ({
              ...i.location!,
              bookingId: b.id,
              carName: i.carName,
              customerName: d.users.find((u) => u.id === b.userId)?.fullName ?? 'Unknown',
              startDate: i.startDate,
              endDate: i.endDate,
            })),
        )
        .filter((r) => !query.status || r.deliveryStatus === query.status)
        .filter((r) => !query.pickupType || r.pickupType === query.pickupType)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
      return paginate(rows, query.page, query.limit ?? 10)
    })
  return apiRequest('/bookings/locations', { query: { ...query } })
}

export function updateDelivery(
  locationId: number,
  input: { deliveryStatus: DeliveryStatus; scheduledTime: string | null },
): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const booking = db().bookings.find((b) => b.items.some((i) => i.location?.id === locationId))
      const item = booking?.items.find((i) => i.location?.id === locationId)
      if (!booking || !item?.location) throw new ApiError(404, 'Pickup or delivery record not found.')
      item.location.deliveryStatus = input.deliveryStatus
      item.location.scheduledTime = input.scheduledTime
      notify(booking.userId, 'Delivery update', `${item.carName}: ${input.deliveryStatus}.`)
      log(admin.id, `Delivery set to ${input.deliveryStatus}`, 'booking_locations', locationId)
      save()
    })
  return apiRequest(`/bookings/locations/${locationId}`, { method: 'PATCH', body: input })
}
