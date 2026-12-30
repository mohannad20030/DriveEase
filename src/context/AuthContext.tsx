import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authApi from '../api/authApi'
import type { LoginInput, RegisterInput, User } from '../types/user'

export interface AuthContextValue {
  user: User | null
  loading: boolean
  isAdmin: boolean
  isCompanyManager: boolean
  login: (input: LoginInput) => Promise<User>
  register: (input: RegisterInput) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (user: User) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

// Remembers who is logged in, and shares it with the whole website.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Asks the backend who is logged in, because the website cannot read the login cookie.
  const refreshUser = useCallback(async () => {
    try {
      setUser(await authApi.getMe())
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    refreshUser().finally(() => setLoading(false))
  }, [refreshUser])

  // Logs in and remembers the user.
  const login = useCallback(async (input: LoginInput) => {
    const result = await authApi.login(input)
    setUser(result.user)
    return result.user
  }, [])

  // Creates an account and remembers the user.
  const register = useCallback(async (input: RegisterInput) => {
    const result = await authApi.register(input)
    setUser(result.user)
    return result.user
  }, [])

  // Logs out and forgets the user.
  const logout = useCallback(async () => {
    await authApi.logout()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAdmin: user?.role === 'Admin',
      isCompanyManager: user?.customerType === 'Company',
      login,
      register,
      logout,
      refreshUser,
      setUser,
    }),
    [user, loading, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
