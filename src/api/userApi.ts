import { ApiError, USE_MOCKS, apiRequest, mock } from './client'
import { currentUser, db, includesText, log, notify, paginate, publicUser, requireAdmin, save } from './mockDb'
import type { Paginated } from '../types/api'
import type { AccountStatus, UpdateProfileInput, User } from '../types/user'

export interface CustomerQuery {
  page?: number
  limit?: number
  search?: string
  status?: AccountStatus | ''
  customerType?: 'Individual' | 'Company' | ''
  verified?: 'yes' | 'no' | ''
}

export function listCustomers(query: CustomerQuery): Promise<Paginated<User>> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      const rows = db()
        .users.filter((u) => u.role === 'Customer')
        .map(publicUser)
        .filter((u) => includesText([u.fullName, u.email, u.phone], query.search))
        .filter((u) => !query.status || u.accountStatus === query.status)
        .filter((u) => !query.customerType || u.customerType === query.customerType)
        .filter((u) => !query.verified || u.isVerified === (query.verified === 'yes'))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return paginate(rows, query.page, query.limit)
    })
  return apiRequest('/users', { query: { ...query } })
}

export function updateUserStatus(userId: number, accountStatus: AccountStatus): Promise<User> {
  if (USE_MOCKS)
    return mock(() => {
      const admin = requireAdmin()
      const user = db().users.find((u) => u.id === userId)
      if (!user) throw new ApiError(404, 'Customer not found.')
      user.accountStatus = accountStatus
      notify(user.id, 'Account status changed', `Your account is now ${accountStatus.toLowerCase()}.`)
      log(admin.id, `Set account status to ${accountStatus}`, 'users', user.id)
      save()
      return publicUser(user)
    })
  return apiRequest(`/users/${userId}/status`, { method: 'PATCH', body: { accountStatus } })
}

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      user.fullName = input.fullName.trim()
      user.phone = input.phone.trim() || null
      if (input.profileImageUrl !== undefined) user.profileImageUrl = input.profileImageUrl
      log(user.id, 'Updated profile', 'users', user.id)
      save()
      return publicUser(user)
    })
  return apiRequest('/users/me', { method: 'PATCH', body: input })
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (USE_MOCKS)
    return mock(() => {
      const user = currentUser()!
      if (user.password !== currentPassword) {
        throw new ApiError(400, 'Your current password is incorrect.', { currentPassword: 'Incorrect password.' })
      }
      user.password = newPassword
      save()
    })
  return apiRequest('/users/me/password', { method: 'PATCH', body: { currentPassword, newPassword } })
}
