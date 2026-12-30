import { apiRequest } from './client'
import type { AuthResponse, LoginInput, RegisterInput, User } from '../types/user'

export interface ForgotPasswordInput {
  email: string
}

export interface ResetPasswordInput {
  token: string
  newPassword: string
}

export interface MessageResponse {
  message: string
}

// Logs in. The backend saves the login in a cookie.
export function login(input: LoginInput): Promise<AuthResponse> {
  return apiRequest('/auth/login', { method: 'POST', body: input })
}

// Creates an account and logs in. The backend saves the login in a cookie.
export function register(input: RegisterInput): Promise<AuthResponse> {
  return apiRequest('/auth/register', { method: 'POST', body: input })
}

// Asks for an email with a reset link.
export async function forgotPassword(input: ForgotPasswordInput): Promise<MessageResponse> {
  const email = input.email.trim().toLowerCase()


  return apiRequest<MessageResponse>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  })
}

// Sends the new password with the token from the reset link.
export async function resetPassword(input: ResetPasswordInput): Promise<MessageResponse> {

  return apiRequest<MessageResponse>('/auth/reset-password', {
    method: 'POST',
    body: {
      token: input.token.trim(),
      newPassword: input.newPassword,
    },
  })
}

// Gets the logged-in user.
export function getMe(): Promise<User> {
  return apiRequest<User>('/auth/me')
}

// Logs out. Only the backend can delete the cookie.
export function logout(): Promise<MessageResponse> {
  return apiRequest('/auth/logout', { method: 'POST' })
}
