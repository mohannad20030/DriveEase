import { HttpError } from '../errors/httpError.js'
import { isUniqueViolation } from '../utils/databaseErrors.js'
import {
  deleteFeatureById,
  findAllFeatures,
  findFeatureByName,
  insertFeature,
  updateFeatureById,
  type Feature,
} from './featureRepository.js'
import type { FeatureInput } from './featureValidation.js'

const NOT_FOUND = 'Feature not found.'
const duplicateName = () =>
  new HttpError(409, 'A feature with this name already exists.', { name: 'A feature with this name already exists.' })

export function listFeatures(): Promise<Feature[]> {
  return findAllFeatures()
}

/** Names must be unique, ignoring capital letters ("SUV" and "suv" are the same). */
async function assertNameIsFree(name: string, exceptId?: number): Promise<void> {
  const existing = await findFeatureByName(name)
  if (existing && existing.id !== exceptId) throw duplicateName()
}

export async function createFeature(input: FeatureInput): Promise<Feature> {
  await assertNameIsFree(input.name)
  try {
    return await insertFeature(input)
  } catch (error) {
    // Someone else saved the same name at the same moment.
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

export async function updateFeature(id: number, input: FeatureInput): Promise<Feature> {
  await assertNameIsFree(input.name, id)
  try {
    const feature = await updateFeatureById(id, input)
    if (!feature) throw new HttpError(404, NOT_FOUND)
    return feature
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

/** Deleting a feature also removes it from every car that had it. */
export async function deleteFeature(id: number): Promise<void> {
  if (!(await deleteFeatureById(id))) throw new HttpError(404, NOT_FOUND)
}
