import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { changeDelivery, listDeliveries } from './deliveryService.js'
import { deliveryIdParamsSchema, listDeliveriesQuerySchema, updateDeliverySchema } from './deliveryValidation.js'

export async function getDeliveries(req: Request, res: Response) {
  const query = validate(listDeliveriesQuerySchema, req.query)
  const deliveries = await listDeliveries(query)
  return res.json(deliveries)
}

export async function patchDelivery(req: Request, res: Response) {
  const { id } = validate(deliveryIdParamsSchema, req.params)
  const changes = validate(updateDeliverySchema, req.body)

  const delivery = await changeDelivery(id, changes)
  return res.json(delivery)
}
