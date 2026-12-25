import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import {
  createCompanyForUser,
  getCompanyBookingsForUser,
  getCompanyForUser,
  getCompanyInvoicesForUser,
  getCompanyPaymentsForUser,
  searchCompaniesForUser,
  updateCompanyForUser,
  updateMyCompanyForUser,
} from './companyService.js'
import { createCompanySchema, updateCompanySchema } from './companyValidation.js'

export async function handleGetMyCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const company = await getCompanyForUser(user.id)
  return res.json({ company })
}

export async function handleCreateCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const input = validate(createCompanySchema, req.body)
  const company = await createCompanyForUser(user.id, input)
  return res.status(201).json({ company })
}

export async function handleUpdateMyCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const input = validate(updateCompanySchema, req.body)
  const company = await updateMyCompanyForUser(user.id, input)
  return res.json({ company })
}

export async function handleUpdateCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const input = validate(updateCompanySchema, req.body)
  const company = await updateCompanyForUser(companyId, user.id, input)
  return res.json({ company })
}

export async function handleSearchCompanies(req: Request, res: Response) {
  getLoggedInUser(req)
  const search = typeof req.query.search === 'string' ? req.query.search : ''
  const companies = await searchCompaniesForUser(search)
  return res.json({ companies })
}

export async function handleGetCompanyBookings(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const bookings = await getCompanyBookingsForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ bookings })
}

export async function handleGetCompanyPayments(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const payments = await getCompanyPaymentsForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ payments })
}

export async function handleGetCompanyInvoices(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const invoices = await getCompanyInvoicesForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ invoices })
}
