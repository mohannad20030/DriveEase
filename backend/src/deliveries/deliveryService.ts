import type { PoolClient } from 'pg'
import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { lockBookingStatus } from '../invoices/invoiceRepository.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import {
  addToBookingTotals,
  bookingIsPaid,
  findDeliveries,
  findDeliveryById,
  updateDelivery,
  type Delivery,
  type DeliveryChanges,
  type DeliveryStatus,
  type PickupType,
} from './deliveryRepository.js'
import type { ListDeliveriesQuery } from './deliveryValidation.js'

const STATUSES_BY_PICKUP_TYPE: Record<PickupType, DeliveryStatus[]> = {
  Office: ['Pending', 'Scheduled', 'Cancelled'],
  Delivery: ['Pending', 'Scheduled', 'Out for Delivery', 'Cancelled'],
}

// Gets one page of pickups and deliveries for the admin.
export async function listDeliveries(query: ListDeliveriesQuery): Promise<Paginated<Delivery>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findDeliveries(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Changes a pickup or delivery, but only before the car is handed over.
export function changeDelivery(deliveryId: number, changes: DeliveryChanges): Promise<Delivery> {
  return withTransaction(async (client) => {
    const delivery = await getLockedDelivery(client, deliveryId)

    if (delivery.itemStatus !== 'Approved') {
      throw new HttpError(409, 'This car was already handed over, so its pickup or delivery cannot change.')
    }

    if (!STATUSES_BY_PICKUP_TYPE[delivery.pickupType].includes(changes.deliveryStatus)) {
      throw new HttpError(400, `"${changes.deliveryStatus}" cannot be used for ${describe(delivery.pickupType)}.`)
    }

    if (changes.deliveryFee !== delivery.deliveryFee) {
      await changeFee(client, delivery, changes.deliveryFee)
    }

    await updateDelivery(client, deliveryId, changes)
    return getDelivery(client, deliveryId)
  })
}

// Gets a pickup or delivery, or sends 404 if it does not exist.
async function getDelivery(client: PoolClient, deliveryId: number): Promise<Delivery> {
  const delivery = await findDeliveryById(client, deliveryId)
  if (!delivery) {
    throw new HttpError(404, 'Pickup or delivery of an approved booking not found.')
  }
  return delivery
}

// Locks the booking first, then reads the delivery again to have its newest values.
async function getLockedDelivery(client: PoolClient, deliveryId: number): Promise<Delivery> {
  const { bookingId } = await getDelivery(client, deliveryId)
  await lockBookingStatus(client, bookingId)
  return getDelivery(client, deliveryId)
}

// Changes the delivery fee. Office pickup is free, and the fee cannot change after the customer paid.
async function changeFee(client: PoolClient, delivery: Delivery, newFee: number): Promise<void> {
  if (delivery.pickupType === 'Office') {
    throw new HttpError(400, 'Office pickup is free, so it cannot have a delivery fee.')
  }
  if (await bookingIsPaid(client, delivery.bookingId)) {
    throw new HttpError(409, 'This booking is already paid, so the delivery fee cannot change.')
  }

  await addToBookingTotals(client, delivery, newFee - delivery.deliveryFee)
}

// Returns the words that we use in the error message.
function describe(pickupType: PickupType): string {
  return pickupType === 'Office' ? 'an office pickup' : 'a delivery'
}
