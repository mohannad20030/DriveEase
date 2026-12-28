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

// Gets one page of customers, for the admin.
export function listCustomers(query: CustomerQuery): Promise<Paginated<User>> {
  return apiRequest('/users', { query: { ...query } })
}

// Gets one customer with their documents and bookings.
export function getCustomerDetails(customerId: number): Promise<CustomerDetails> {
  return apiRequest(`/users/${customerId}`)
}

// Changes the account status of a customer.
export function updateUserStatus(userId: number, accountStatus: AccountStatus): Promise<User> {
  return apiRequest(`/users/${userId}/status`, { method: 'PATCH', body: { accountStatus } })
}

// Saves the name and the phone of the logged-in user.
export function updateProfile(input: UpdateProfileInput): Promise<User> {
  return apiRequest('/users/me', { method: 'PATCH', body: input })
}

// Uploads a new profile photo.
export function uploadProfilePhoto(photo: File): Promise<User> {
  const form = new FormData()
  form.append('image', photo)
  return apiRequest('/users/me', { method: 'PATCH', body: form })
}

// Deletes the account, after checking the password.
export function deleteAccount(currentPassword: string): Promise<void> {
  return apiRequest('/users/me', { method: 'DELETE', body: { currentPassword } })
}

// Changes the password of the logged-in user.
export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return apiRequest('/users/me/password', { method: 'PATCH', body: { currentPassword, newPassword } })
}

// Changes the email of the logged-in user.
export function changeEmail(newEmail: string, currentPassword: string): Promise<void> {
  return apiRequest('/users/me/email', { method: 'PATCH', body: { newEmail, currentPassword } })
}
