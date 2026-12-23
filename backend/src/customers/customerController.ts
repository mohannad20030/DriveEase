import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { changeCustomerStatus, getCustomerDetails, listCustomers } from './customerService.js'
import { changeStatusSchema, customerIdParamsSchema, listCustomersQuerySchema } from './customerValidation.js'

export async function getCustomers(req: Request, res: Response) {
  const query = validate(listCustomersQuerySchema, req.query)
  const customers = await listCustomers(query)
  return res.json(customers)
}

export async function getCustomer(req: Request, res: Response) {
  const { id } = validate(customerIdParamsSchema, req.params)
  const customer = await getCustomerDetails(id)
  return res.json(customer)
}

export async function patchCustomerStatus(req: Request, res: Response) {
  if (!req.user) {
    throw new HttpError(401, 'Please log in to continue.')
  }

  const { id } = validate(customerIdParamsSchema, req.params)
  const { accountStatus } = validate(changeStatusSchema, req.body)

  const customer = await changeCustomerStatus(id, accountStatus, req.user.id)
  return res.json(customer)
}
