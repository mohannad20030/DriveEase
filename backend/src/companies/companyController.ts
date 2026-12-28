import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import { createCompanyForUser, getCompanyBookingsForUser, getCompanyForUser, getCompanyInvoicesForUser, getCompanyPaymentsForUser, searchCompaniesForUser, updateCompanyForUser, updateMyCompanyForUser, } from './companyService.js'
import { createCompanySchema, updateCompanySchema } from './companyValidation.js'

// Sends the company of the logged-in user.
export async function handleGetMyCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const company = await getCompanyForUser(user.id)
  return res.json({ company })
}

// Checks the input and creates a company. Sends 201 (created).
export async function handleCreateCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const input = validate(createCompanySchema, req.body)
  const company = await createCompanyForUser(user.id, input)
  return res.status(201).json({ company })
}

// Checks the input and updates the company of the logged-in user.
export async function handleUpdateMyCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const input = validate(updateCompanySchema, req.body)
  const company = await updateMyCompanyForUser(user.id, input)
  return res.json({ company })
}

// Checks the input and updates the company with this id.
export async function handleUpdateCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const input = validate(updateCompanySchema, req.body)
  const company = await updateCompanyForUser(companyId, user.id, input)
  return res.json({ company })
}

// Sends the companies that match the search text.
export async function handleSearchCompanies(req: Request, res: Response) {
  getLoggedInUser(req)
  const search = typeof req.query.search === 'string' ? req.query.search : ''
  const companies = await searchCompaniesForUser(search)
  return res.json({ companies })
}

// Sends the bookings of a company.
export async function handleGetCompanyBookings(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const bookings = await getCompanyBookingsForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ bookings })
}

// Sends the payments of a company.
export async function handleGetCompanyPayments(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const payments = await getCompanyPaymentsForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ payments })
}

// Sends the invoices of a company.
export async function handleGetCompanyInvoices(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const invoices = await getCompanyInvoicesForUser(getIdFromUrl(req, 'id'), user.id, user.role)
  return res.json({ invoices })
}
