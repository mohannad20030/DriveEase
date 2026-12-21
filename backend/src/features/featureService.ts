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

const FEATURE_NOT_FOUND_MESSAGE = 'Feature not found.'
const DUPLICATE_NAME_MESSAGE = 'A feature with this name already exists.'

function duplicateNameError(): HttpError {
  return new HttpError(409, DUPLICATE_NAME_MESSAGE, { name: DUPLICATE_NAME_MESSAGE })
}

export function listFeatures(): Promise<Feature[]> {
  return findAllFeatures()
}

async function checkNameIsFree(name: string, featureIdToIgnore?: number): Promise<void> {
  const featureWithSameName = await findFeatureByName(name)

  if (featureWithSameName && featureWithSameName.id !== featureIdToIgnore) {
    throw duplicateNameError()
  }
}

export async function createFeature(input: FeatureInput): Promise<Feature> {
  await checkNameIsFree(input.name)

  try {
    return await insertFeature(input)
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError()
    throw error
  }
}

export async function updateFeature(id: number, input: FeatureInput): Promise<Feature> {
  await checkNameIsFree(input.name, id)

  let feature: Feature | null
  try {
    feature = await updateFeatureById(id, input)
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError()
    throw error
  }

  if (!feature) {
    throw new HttpError(404, FEATURE_NOT_FOUND_MESSAGE)
  }
  return feature
}

export async function deleteFeature(id: number): Promise<void> {
  const wasDeleted = await deleteFeatureById(id)

  if (!wasDeleted) {
    throw new HttpError(404, FEATURE_NOT_FOUND_MESSAGE)
  }
}
