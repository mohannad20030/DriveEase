import { apiRequest } from './client'
import type { Paginated } from '../types/api'
import type { AccountStatus, CustomerDetails, UpdateProfileInput, User } from '../types/user'

export interface CustomerQuery {
  page?: number
  limit?: number
  search?: string
  status?: AccountStatus | ''
  customerType?: 'Individual' | 'Company' | ''
  verified?: 'yes' | 'no' | ''
}

export function listCustomers(query: CustomerQuery): Promise<Paginated<User>> {
  return apiRequest('/users', { query: { ...query } })
}

export function getCustomerDetails(customerId: number): Promise<CustomerDetails> {
  return apiRequest(`/users/${customerId}`)
}

export function updateUserStatus(userId: number, accountStatus: AccountStatus): Promise<User> {
  return apiRequest(`/users/${userId}/status`, { method: 'PATCH', body: { accountStatus } })
}

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  return apiRequest('/users/me', { method: 'PATCH', body: input })
}

export function uploadProfilePhoto(photo: File): Promise<User> {
  const form = new FormData()
  form.append('image', photo)
  return apiRequest('/users/me', { method: 'PATCH', body: form })
}

export function deleteAccount(currentPassword: string): Promise<void> {
  return apiRequest('/users/me', { method: 'DELETE', body: { currentPassword } })
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return apiRequest('/users/me/password', { method: 'PATCH', body: { currentPassword, newPassword } })
}

export function changeEmail(newEmail: string, currentPassword: string): Promise<void> {
  return apiRequest('/users/me/email', { method: 'PATCH', body: { newEmail, currentPassword } })
}
