import type { Request, Response } from 'express'
import { HttpError } from '../errors/httpError.js'
import { validate } from '../middleware/validate.js'
import { getIdFromUrl, getLoggedInUser } from '../utils/request.js'
import { getCompanyForUser } from './companyService.js'
import { getCompanyMembers, getEligibleDrivers, getMyMemberships, updateCompanyMemberStatus, } from './memberService.js'
import { updateMemberStatusSchema } from './memberValidation.js'

// Gets the company id of this user, or sends 404 if they have no company.
async function getMyCompanyId(userId: number): Promise<number> {
  const company = await getCompanyForUser(userId)
  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }
  return company.id
}

// Reads the new member status from the request and checks it.
function getNewStatus(req: Request) {
  const status = req.body?.membershipStatus ?? req.body?.status
  return validate(updateMemberStatusSchema, { status }).status
}

// Sends the companies and the invitations of the logged-in user.
export async function handleGetMyMemberships(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const memberships = await getMyMemberships(user.id)
  return res.json({ memberships })
}

// Sends the members of the logged-in user's company.
export async function handleListMyCompanyMembers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = await getMyCompanyId(user.id)
  const members = await getCompanyMembers(companyId, user.id, user.role === 'Admin')
  return res.json({ members })
}

// Sends the members of the company with this id.
export async function handleListCompanyMembers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const members = await getCompanyMembers(companyId, user.id, user.role === 'Admin')
  return res.json({ members })
}

// Removes a member of the logged-in user's company, or cancels an invitation.
export async function handleUpdateMyCompanyMemberStatus(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = await getMyCompanyId(user.id)
  const memberId = getIdFromUrl(req, 'userId')
  const membership = await updateCompanyMemberStatus(companyId, user.id, memberId, getNewStatus(req))
  return res.json({ membership })
}

// Removes a member of the company with this id, or cancels an invitation.
export async function handleUpdateMemberStatus(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const companyId = getIdFromUrl(req, 'id')
  const memberId = getIdFromUrl(req, 'userId')
  const membership = await updateCompanyMemberStatus(companyId, user.id, memberId, getNewStatus(req))
  return res.json({ membership })
}

// Sends the people that this user can choose as drivers.
export async function handleGetEligibleDrivers(req: Request, res: Response) {
  const user = getLoggedInUser(req)
  const drivers = await getEligibleDrivers(user.id)
  return res.json({ drivers })
}

