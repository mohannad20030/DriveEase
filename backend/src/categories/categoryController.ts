import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { createCategory, deleteCategory, listCategories, updateCategory } from './categoryService.js'
import { categoryIdParamsSchema, categoryInputSchema } from './categoryValidation.js'

/** GET /api/categories (everyone) */
export async function getCategories(_req: Request, res: Response) {
  return res.json(await listCategories())
}

/** POST /api/categories (admin) */
export async function postCategory(req: Request, res: Response) {
  const input = validate(categoryInputSchema, req.body)
  return res.status(201).json(await createCategory(input))
}

/** PUT /api/categories/:id (admin) */
export async function putCategory(req: Request, res: Response) {
  const { id } = validate(categoryIdParamsSchema, req.params)
  const input = validate(categoryInputSchema, req.body)
  return res.json(await updateCategory(id, input))
}

/** DELETE /api/categories/:id (admin) */
export async function removeCategory(req: Request, res: Response) {
  const { id } = validate(categoryIdParamsSchema, req.params)
  await deleteCategory(id)
  return res.status(204).end()
}
