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

const CATEGORY_NOT_FOUND_MESSAGE = 'Category not found.'
const DUPLICATE_NAME_MESSAGE = 'A category with this name already exists.'
const CATEGORY_IN_USE_MESSAGE = 'Cars still use this category. Move them to another category first.'

// Makes the 409 error for a name that already exists.
function duplicateNameError(): HttpError {
  return new HttpError(409, DUPLICATE_NAME_MESSAGE, { name: DUPLICATE_NAME_MESSAGE })
}

// Makes the 409 error for a category that cars still use.
function categoryInUseError(): HttpError {
  return new HttpError(409, CATEGORY_IN_USE_MESSAGE)
}

// Gets all the categories.
export function listCategories(): Promise<Category[]> {
  return findAllCategories()
}

// Checks that no other category has this name. When we update, the category itself is ignored.
async function checkNameIsFree(name: string, categoryIdToIgnore?: number): Promise<void> {
  const categoryWithSameName = await findCategoryByName(name)

  if (categoryWithSameName && categoryWithSameName.id !== categoryIdToIgnore) {
    throw duplicateNameError()
  }
}

// Adds a category if its name is free. The database checks the name again, in case two admins save at the
// same time.
export async function createCategory(input: CategoryInput): Promise<Category> {
  await checkNameIsFree(input.name)

  try {
    return await insertCategory(input)
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError()
    throw error
  }
}

// Updates a category if the new name is free, or sends 404 if the category does not exist.
export async function updateCategory(id: number, input: CategoryInput): Promise<Category> {
  await checkNameIsFree(input.name, id)

  let category: Category | null
  try {
    category = await updateCategoryById(id, input)
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError()
    throw error
  }

  if (!category) {
    throw new HttpError(404, CATEGORY_NOT_FOUND_MESSAGE)
  }
  return category
}

// Deletes a category, but only if no car uses it.
export async function deleteCategory(id: number): Promise<void> {
  const usedByCars = await isCategoryUsedByCars(id)
  if (usedByCars) {
    throw categoryInUseError()
  }

  let wasDeleted: boolean
  try {
    wasDeleted = await deleteCategoryById(id)
  } catch (error) {
    if (isForeignKeyViolation(error)) throw categoryInUseError()
    throw error
  }

  if (!wasDeleted) {
    throw new HttpError(404, CATEGORY_NOT_FOUND_MESSAGE)
  }
}
