import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { createFeature, deleteFeature, listFeatures, updateFeature } from './featureService.js'
import { featureIdParamsSchema, featureInputSchema } from './featureValidation.js'

/** GET /api/features (everyone) */
export async function getFeatures(_req: Request, res: Response) {
  return res.json(await listFeatures())
}

/** POST /api/features (admin) */
export async function postFeature(req: Request, res: Response) {
  const input = validate(featureInputSchema, req.body)
  return res.status(201).json(await createFeature(input))
}

/** PUT /api/features/:id (admin) */
export async function putFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  const input = validate(featureInputSchema, req.body)
  return res.json(await updateFeature(id, input))
}

/** DELETE /api/features/:id (admin) */
export async function removeFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  await deleteFeature(id)
  return res.status(204).end()
}
