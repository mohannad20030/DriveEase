import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { createFeature, deleteFeature, listFeatures, updateFeature } from './featureService.js'
import { featureIdParamsSchema, featureInputSchema } from './featureValidation.js'

export async function getFeatures(_req: Request, res: Response) {
  const features = await listFeatures()
  return res.json(features)
}

export async function postFeature(req: Request, res: Response) {
  const input = validate(featureInputSchema, req.body)
  const feature = await createFeature(input)
  return res.status(201).json(feature)
}

export async function putFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  const input = validate(featureInputSchema, req.body)
  const feature = await updateFeature(id, input)
  return res.json(feature)
}

export async function removeFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  await deleteFeature(id)
  return res.status(204).end()
}
