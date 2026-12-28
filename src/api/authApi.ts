import { apiRequest, setToken } from './client'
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

// Logs in and saves the token in the browser.
export async function login(input: LoginInput): Promise<AuthResponse> {
  const result = await apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: input })
  setToken(result.token)
  return result
}

// Creates an account and saves the token in the browser.
export async function register(input: RegisterInput): Promise<AuthResponse> {
  const result = await apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: input })
  setToken(result.token)
  return result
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

// Deletes the token from the browser.
export function logout(): void {
  setToken(null)
}