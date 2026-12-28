import { useContext } from 'react'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'

// Gives a component the logged-in user, and the login and logout functions.
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.')
  return value
}
