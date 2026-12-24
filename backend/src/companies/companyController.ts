import type { NextFunction, Request, Response } from 'express'
import type { ZodError } from 'zod'
import { HttpError } from '../errors/httpError.js'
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

function parsePositiveIntId(raw: string | string[] | undefined, name = 'id'): number {
  const value = Array.isArray(raw) ? raw[0] : raw
  const id = Number(value)
  if (!value || !Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, `Invalid ${name}.`, { [name]: `Invalid ${name}.` })
  }
  return id
}

function zodIssuesToFieldErrors(error: ZodError): Record<string, string> {
  const details: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = typeof issue.path[0] === 'string' ? issue.path[0] : 'form'
    if (!Object.prototype.hasOwnProperty.call(details, key)) {
      details[key] = issue.message
    }
  }
  return details
}

export async function handleGetMyCompany(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const company = await getCompanyForUser(req.user.id)
    res.status(200).json({ company })
  } catch (error) {
    next(error)
  }
}

export async function handleCreateCompany(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const parsed = createCompanySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid company data.', zodIssuesToFieldErrors(parsed.error))
    }

    const company = await createCompanyForUser(req.user.id, parsed.data)
    res.status(201).json({ company })
  } catch (error) {
    next(error)
  }
}

export async function handleUpdateMyCompany(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const parsed = updateCompanySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid company data.', zodIssuesToFieldErrors(parsed.error))
    }

    const company = await updateMyCompanyForUser(req.user.id, parsed.data)
    res.status(200).json({ company })
  } catch (error) {
    next(error)
  }
}

export async function handleUpdateCompany(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const parsed = updateCompanySchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid company data.', zodIssuesToFieldErrors(parsed.error))
    }

    const company = await updateCompanyForUser(companyId, req.user.id, parsed.data)
    res.status(200).json({ company })
  } catch (error) {
    next(error)
  }
}

export async function handleSearchCompanies(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const rawSearch = req.query.search
    const search = typeof rawSearch === 'string' ? rawSearch.trim() : ''
    const companies = await searchCompaniesForUser(search)
    res.status(200).json({ companies })
  } catch (error) {
    next(error)
  }
}

export async function handleGetCompanyBookings(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const bookings = await getCompanyBookingsForUser(companyId, req.user.id, req.user.role)
    res.status(200).json({ bookings })
  } catch (error) {
    next(error)
  }
}

export async function handleGetCompanyPayments(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const payments = await getCompanyPaymentsForUser(companyId, req.user.id, req.user.role)
    res.status(200).json({ payments })
  } catch (error) {
    next(error)
  }
}

export async function handleGetCompanyInvoices(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      throw new HttpError(401, 'Please log in to continue.')
    }

    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const invoices = await getCompanyInvoicesForUser(companyId, req.user.id, req.user.role)
    res.status(200).json({ invoices })
  } catch (error) {
    next(error)
  }
}