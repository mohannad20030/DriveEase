import type { Request, Response } from 'express'
import { logActivity } from '../activityLogs/activityLogService.js'
import { validate } from '../middleware/validate.js'
import { changeDelivery, listDeliveries } from './deliveryService.js'
import { deliveryIdParamsSchema, listDeliveriesQuerySchema, updateDeliverySchema } from './deliveryValidation.js'

// Sends the list of pickups and deliveries to the admin, page by page.
export async function getDeliveries(req: Request, res: Response) {
  const query = validate(listDeliveriesQuerySchema, req.query)
  const deliveries = await listDeliveries(query)
  return res.json(deliveries)
}

// The admin changes the status, the time or the fee. This is also saved in the activity logs.
export async function patchDelivery(req: Request, res: Response) {
  const { id } = validate(deliveryIdParamsSchema, req.params)
  const changes = validate(updateDeliverySchema, req.body)

  const delivery = await changeDelivery(id, changes)
  await logActivity(req.user?.id, 'DELIVERY_UPDATED', 'booking_locations', id)
  return res.json(delivery)
}
