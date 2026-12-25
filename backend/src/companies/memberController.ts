import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import { getCompanyForUser } from './companyService.js'
import {
  getCompanyMembers,
  getEligibleDrivers,
  getMyMemberships,
  requestJoinCompany,
  updateCompanyMemberStatus,
} from './memberService.js'
import { updateMemberStatusSchema } from './memberValidation.js'

async function getMyCompanyId(userId: number): Promise<number> {
  const company = await getCompanyForUser(userId)
  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }
  return company.id
}

function getNewStatus(req: Request) {
  const status = req.body?.membershipStatus ?? req.body?.status
  return validate(updateMemberStatusSchema, { status }).status
}

export async function handleGetMyMemberships(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const memberships = await getMyMemberships(user.id)
  return res.json({ memberships })
}

export async function handleListMyCompanyMembers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = await getMyCompanyId(user.id)
  const members = await getCompanyMembers(companyId, user.id, user.role === 'Admin')
  return res.json({ members })
}

export async function handleListCompanyMembers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const members = await getCompanyMembers(companyId, user.id, user.role === 'Admin')
  return res.json({ members })
}

export async function handleUpdateMyCompanyMemberStatus(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = await getMyCompanyId(user.id)
  const memberId = getIdFromUrl(req, 'userId')
  const membership = await updateCompanyMemberStatus(companyId, user.id, memberId, getNewStatus(req))
  return res.json({ membership })
}

export async function handleUpdateMemberStatus(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const memberId = getIdFromUrl(req, 'userId')
  const membership = await updateCompanyMemberStatus(companyId, user.id, memberId, getNewStatus(req))
  return res.json({ membership })
}

export async function handleGetEligibleDrivers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const drivers = await getEligibleDrivers(user.id)
  return res.json({ drivers })
}

export async function handleJoinCompany(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const membership = await requestJoinCompany(getIdFromUrl(req, 'id'), user.id)
  return res.status(201).json({ membership })
}
