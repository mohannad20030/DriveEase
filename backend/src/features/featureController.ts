import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { createFeature, deleteFeature, listFeatures, updateFeature } from './featureService.js'
import { featureIdParamsSchema, featureInputSchema } from './featureValidation.js'

// Sends all the features.
export async function getFeatures(_req: Request, res: Response) {
  const features = await listFeatures()
  return res.json(features)
}

// Checks the input and adds a new feature. Sends 201 (created).
export async function postFeature(req: Request, res: Response) {
  const input = validate(featureInputSchema, req.body)
  const feature = await createFeature(input)
  return res.status(201).json(feature)
}

// Checks the id and the input, then updates the feature.
export async function putFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  const input = validate(featureInputSchema, req.body)
  const feature = await updateFeature(id, input)
  return res.json(feature)
}

// Deletes a feature. Sends 204 (done, nothing to send back).
export async function removeFeature(req: Request, res: Response) {
  const { id } = validate(featureIdParamsSchema, req.params)
  await deleteFeature(id)
  return res.status(204).end()
}
