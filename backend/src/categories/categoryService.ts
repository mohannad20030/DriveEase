import { HttpError } from '../errors/httpError.js'
import { isForeignKeyViolation, isUniqueViolation } from '../utils/databaseErrors.js'
import {
  deleteCategoryById,
  findAllCategories,
  findCategoryByName,
  insertCategory,
  isCategoryUsedByCars,
  updateCategoryById,
  type Category,
} from './categoryRepository.js'
import type { CategoryInput } from './categoryValidation.js'

const NOT_FOUND = 'Category not found.'
const duplicateName = () =>
  new HttpError(409, 'A category with this name already exists.', { name: 'A category with this name already exists.' })
const inUse = () => new HttpError(409, 'Cars still use this category. Move them to another category first.')

export function listCategories(): Promise<Category[]> {
  return findAllCategories()
}

/** Names must be unique, ignoring capital letters ("SUV" and "suv" are the same). */
async function assertNameIsFree(name: string, exceptId?: number): Promise<void> {
  const existing = await findCategoryByName(name)
  if (existing && existing.id !== exceptId) throw duplicateName()
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  await assertNameIsFree(input.name)
  try {
    return await insertCategory(input)
  } catch (error) {
    // Someone else saved the same name at the same moment.
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

export async function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  await assertNameIsFree(input.name, id)
  try {
    const category = await updateCategoryById(id, input)
    if (!category) throw new HttpError(404, NOT_FOUND)
    return category
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName()
    throw error
  }
}

export async function deleteCategory(id: number): Promise<void> {
  if (await isCategoryUsedByCars(id)) throw inUse()
  try {
    if (!(await deleteCategoryById(id))) throw new HttpError(404, NOT_FOUND)
  } catch (error) {
    // A car was given this category at the same moment.
    if (isForeignKeyViolation(error)) throw inUse()
    throw error
  }
}
