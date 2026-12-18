import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import Loader from '../components/common/Loader'
import { useAuth } from '../hooks/useAuth'
import type { Role } from '../types/user'

/** Lets only the given role in. Admins who open customer pages go to /admin, and the other way round. */
export default function RoleRoute({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Loader page />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={user.role === 'Admin' ? '/admin' : '/dashboard'} replace />
  return <>{children}</>
}
