import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { authorize } from '../middleware/authorize.js'
import { getCategories, postCategory, putCategory, removeCategory } from './categoryController.js'

export const categoryRoutes = Router()

const onlyAdmins = [authenticate, authorize('Admin')]

categoryRoutes.get('/', getCategories)
categoryRoutes.post('/', onlyAdmins, postCategory)
categoryRoutes.put('/:id', onlyAdmins, putCategory)
categoryRoutes.delete('/:id', onlyAdmins, removeCategory)
