import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { notify } from '../notifications/notificationService.js'
import { findCustomerByEmail, findMembershipStatus, findOwnerAndName, lockCompanyName, saveAnswer, saveInvitation, secondsSinceLastInvitation, type InvitedPerson, } from './invitationRepository.js'
import { findOwnedCompanyId, type MembershipStatus } from './memberRepository.js'

export const MINUTES_BETWEEN_INVITATIONS = 3

// Makes an error that the website shows under the email field.
function emailError(status: number, message: string): HttpError {
  return new HttpError(status, message, { email: message })
}

// Stops with 429 if the last invitation was sent less than 3 minutes ago.
function checkWaitingTime(secondsSinceLast: number | null): void {
  if (secondsSinceLast === null) return

  const minutesLeft = Math.ceil(MINUTES_BETWEEN_INVITATIONS - secondsSinceLast / 60)
  if (minutesLeft > 0) {
    throw emailError(429, `Please wait ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'} before the next invitation.`)
  }
}

// Checks that this person exists and can become a driver of the company.
function checkCanBeInvited(person: InvitedPerson | null, status: MembershipStatus | null): asserts person is InvitedPerson {
  if (!person) throw emailError(404, 'No customer uses this email.')
  if (person.customerType !== 'Individual') throw emailError(400, 'This is a company account, so it cannot be a driver.')
  if (person.accountStatus !== 'Active') throw emailError(400, 'This account is not active.')
  if (status === 'Active') throw emailError(409, 'This person is already in your company.')
  if (status === 'Pending') throw emailError(409, 'This person already has an invitation.')
}

// The owner of a company invites a customer by email to become a driver.
export async function inviteDriver(ownerId: number, email: string) {
  const companyId = await findOwnedCompanyId(ownerId)
  if (companyId === null) throw new HttpError(403, 'Only a company account can invite drivers.')

  return withTransaction(async (client) => {
    const companyName = await lockCompanyName(client, companyId)
    checkWaitingTime(await secondsSinceLastInvitation(client, ownerId))

    const person = await findCustomerByEmail(client, email)
    const status = person && (await findMembershipStatus(client, companyId, person.userId))
    checkCanBeInvited(person, status)

    await saveInvitation(client, companyId, person, ownerId)
    await notify(
      person.userId,
      'Company invitation',
      `${companyName} invited you to be a driver. Open the Company page to answer.`,
      client,
    )
    return { userId: person.userId, fullName: person.fullName, email: person.email }
  })
}

// The invited person accepts or declines, and the owner of the company gets a notification.
export async function answerInvitation(userId: number, companyId: number, accept: boolean): Promise<void> {
  await withTransaction(async (client) => {
    const wasSaved = await saveAnswer(client, companyId, userId, accept)
    if (!wasSaved) throw new HttpError(404, 'This invitation is not open anymore.')

    const { ownerId, fullName } = await findOwnerAndName(client, companyId, userId)
    await notify(
      ownerId,
      accept ? 'Invitation accepted' : 'Invitation declined',
      accept ? `${fullName} is now a driver of your company.` : `${fullName} declined your invitation.`,
      client,
    )
  })
}
