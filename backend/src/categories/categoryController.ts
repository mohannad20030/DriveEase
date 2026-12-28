import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { createCategory, deleteCategory, listCategories, updateCategory } from './categoryService.js'
import { categoryIdParamsSchema, categoryInputSchema } from './categoryValidation.js'

// Sends all the categories.
export async function getCategories(_req: Request, res: Response) {
  const categories = await listCategories()
  return res.json(categories)
}

// Checks the input and adds a new category. Sends 201 (created).
export async function postCategory(req: Request, res: Response) {
  const input = validate(categoryInputSchema, req.body)
  const category = await createCategory(input)
  return res.status(201).json(category)
}

// Checks the id and the input, then updates the category.
export async function putCategory(req: Request, res: Response) {
  const { id } = validate(categoryIdParamsSchema, req.params)
  const input = validate(categoryInputSchema, req.body)
  const category = await updateCategory(id, input)
  return res.json(category)
}

// Deletes a category. Sends 204 (done, nothing to send back).
export async function removeCategory(req: Request, res: Response) {
  const { id } = validate(categoryIdParamsSchema, req.params)
  await deleteCategory(id)
  return res.status(204).end()
}
