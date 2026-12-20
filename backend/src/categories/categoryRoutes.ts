import { Router } from 'express'
import { requireAdmin } from '../middleware/temporaryAdminGuard.js'
import { getCategories, postCategory, putCategory, removeCategory } from './categoryController.js'

export const categoryRoutes = Router()

categoryRoutes.get('/', getCategories)
categoryRoutes.post('/', requireAdmin, postCategory)
categoryRoutes.put('/:id', requireAdmin, putCategory)
categoryRoutes.delete('/:id', requireAdmin, removeCategory)
