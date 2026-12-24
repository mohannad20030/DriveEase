import type { NextFunction, Request, Response } from 'express'
import type { ZodError } from 'zod'
import { HttpError } from '../errors/httpError.js'
import { getCompanyForUser } from './companyService.js'
import {
  getCompanyMembers,
  getEligibleDriversForUser,
  getMyMemberships,
  requestJoinCompany,
  updateCompanyMemberStatus,
} from './memberService.js'
import { updateMemberStatusSchema } from './memberValidation.js'

function parsePositiveIntId(raw: string | string[] | undefined, name: string): number {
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

export async function handleGetMyMemberships(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const memberships = await getMyMemberships(req.user.id)
    res.status(200).json({ memberships })
  } catch (error) {
    next(error)
  }
}

export async function handleListMyCompanyMembers(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const company = await getCompanyForUser(req.user.id)
    if (!company) {
      throw new HttpError(404, 'Company not found.')
    }
    const isAdmin = req.user.role === 'Admin'
    const members = await getCompanyMembers(company.id, req.user.id, isAdmin)
    res.status(200).json({ members })
  } catch (error) {
    next(error)
  }
}

export async function handleUpdateMyCompanyMemberStatus(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const company = await getCompanyForUser(req.user.id)
    if (!company) {
      throw new HttpError(404, 'Company not found.')
    }
    const targetUserId = parsePositiveIntId(req.params.userId, 'userId')

    // companyApi.ts sends { membershipStatus }, while older routes send { status }
    const normalizedBody = {
      status: req.body?.membershipStatus ?? req.body?.status,
    }
    const parsed = updateMemberStatusSchema.safeParse(normalizedBody)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid membership status.', zodIssuesToFieldErrors(parsed.error))
    }

    const membership = await updateCompanyMemberStatus(
      company.id,
      req.user.id,
      targetUserId,
      parsed.data.status,
    )
    res.status(200).json({ membership })
  } catch (error) {
    next(error)
  }
}

export async function handleGetEligibleDrivers(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const drivers = await getEligibleDriversForUser(req.user.id)
    res.status(200).json({ drivers })
  } catch (error) {
    next(error)
  }
}

export async function handleJoinCompany(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const membership = await requestJoinCompany(companyId, req.user.id)
    res.status(201).json({ membership })
  } catch (error) {
    next(error)
  }
}

export async function handleListCompanyMembers(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const isAdmin = req.user.role === 'Admin'
    const members = await getCompanyMembers(companyId, req.user.id, isAdmin)
    res.status(200).json({ members })
  } catch (error) {
    next(error)
  }
}

export async function handleUpdateMemberStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw new HttpError(401, 'Please log in to continue.')
    const companyId = parsePositiveIntId(req.params.id, 'companyId')
    const targetUserId = parsePositiveIntId(req.params.userId, 'userId')

    const parsed = updateMemberStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid membership status.', zodIssuesToFieldErrors(parsed.error))
    }

    const membership = await updateCompanyMemberStatus(
      companyId,
      req.user.id,
      targetUserId,
      parsed.data.status,
    )
    res.status(200).json({ membership })
  } catch (error) {
    next(error)
  }
}