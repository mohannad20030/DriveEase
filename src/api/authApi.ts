import { ApiError, USE_MOCKS, apiRequest, mock, setToken } from './client'
import { db, currentUser, log, nextId, notify, now, publicUser, save, tokenFor } from './mockDb'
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

export async function login(input: LoginInput): Promise<AuthResponse> {
  const result = USE_MOCKS
    ? await mock(() => {
        const user = db().users.find((u) => u.email.toLowerCase() === input.email.trim().toLowerCase())
        if (!user || user.password !== input.password) throw new ApiError(401, 'Incorrect email or password.')
        if (user.accountStatus === 'Suspended' || user.accountStatus === 'Deactivated') {
          throw new ApiError(403, `This account is ${user.accountStatus.toLowerCase()}. Contact support.`)
        }
        log(user.id, 'Logged in', 'users', user.id)
        save()
        return { token: tokenFor(user.id), user: publicUser(user) }
      })
    : await apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: input })
  setToken(result.token)
  return result
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const result = USE_MOCKS
    ? await mock(() => {
        const d = db()
        const email = input.email.trim().toLowerCase()
        if (d.users.some((u) => u.email.toLowerCase() === email)) {
          throw new ApiError(409, 'An account with this email already exists.', { email: 'This email is already registered.' })
        }
        const id = nextId()
        let companyId: number | null = null
        if (input.customerType === 'Company') {
          companyId = nextId()
          d.companies.push({
            id: companyId,
            customerProfileId: id,
            managerUserId: id,
            companyName: input.companyName?.trim() ?? '',
            registrationNumber: input.registrationNumber?.trim() || null,
            address: null,
            contactEmail: email,
            contactPhone: input.phone,
          })
        }
        const user = {
          id,
          fullName: input.fullName.trim(),
          email,
          password: input.password,
          phone: input.phone || null,
          role: 'Customer' as const,
          accountStatus: 'Pending' as const,
          profileImageUrl: null,
          createdAt: now(),
          customerType: input.customerType,
          companyId,
          isVerified: false,
        }
        d.users.push(user)
        notify(id, 'Welcome to DriveEase', 'Upload your ID and driving license so we can verify your account.')
        log(id, 'Registered', 'users', id)
        save()
        return { token: tokenFor(id), user: publicUser(user) }
      })
    : await apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: input })
  setToken(result.token)
  return result
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<MessageResponse> {
  const email = input.email.trim().toLowerCase()

  if (USE_MOCKS) {
    return mock(() => {
      const user = db().users.find((u) => u.email.toLowerCase() === email)
      if (user) {
        log(user.id, 'Requested password reset', 'users', user.id)
        save()
      }
      return {
        message: 'If an account with that email exists, a password reset link has been sent.',
      }
    })
  }

  return apiRequest<MessageResponse>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  })
}

export async function resetPassword(input: ResetPasswordInput): Promise<MessageResponse> {
  if (USE_MOCKS) {
    return mock(() => {
      const token = input.token.trim()
      if (!token) {
        throw new ApiError(400, 'Reset token is invalid or has expired.')
      }
      const target = currentUser(false) ?? db().users[0]
      if (target) {
        target.password = input.newPassword
        log(target.id, 'Reset password', 'users', target.id)
        save()
      }
      return { message: 'Password has been reset successfully.' }
    })
  }

  return apiRequest<MessageResponse>('/auth/reset-password', {
    method: 'POST',
    body: {
      token: input.token.trim(),
      newPassword: input.newPassword,
    },
  })
}

export function getMe(): Promise<User> {
  if (USE_MOCKS) return mock(() => publicUser(currentUser()!), 150)
  return apiRequest<User>('/auth/me')
}

export function logout(): void {
  setToken(null)
}