import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as authApi from '../api/authApi'
import { useAuth } from '../hooks/useAuth'
import type { User } from '../types/user'
import { AuthProvider } from './AuthContext'

vi.mock('../api/authApi')
const api = vi.mocked(authApi)
const SARA = { id: 7, fullName: 'Sara Haddad', role: 'Customer' } as User

// Shows who is logged in.
function LoginStatus() {
  const { user, loading, logout } = useAuth()
  if (loading) return <p>Loading</p>
  return (
    <button type="button" onClick={() => logout().catch(() => {})}>
      {user ? user.fullName : 'Visitor'}
    </button>
  )
}

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

it('stays logged in after the page is opened again', async () => {
  api.getMe.mockResolvedValue(SARA)
  render(<AuthProvider><LoginStatus /></AuthProvider>)

  expect(screen.getByText('Loading')).toBeTruthy()
  expect(await screen.findByText('Sara Haddad')).toBeTruthy()
})

it('shows a visitor when there is no login cookie', async () => {
  api.getMe.mockRejectedValue(new Error('Please log in to continue.'))
  render(<AuthProvider><LoginStatus /></AuthProvider>)

  expect(await screen.findByText('Visitor')).toBeTruthy()
})

it('logs out after the backend deleted the cookie', async () => {
  api.getMe.mockResolvedValue(SARA)
  api.logout.mockResolvedValue({ message: 'Logged out successfully.' })
  render(<AuthProvider><LoginStatus /></AuthProvider>)

  fireEvent.click(await screen.findByText('Sara Haddad'))

  expect(await screen.findByText('Visitor')).toBeTruthy()
})

it('stays logged in when the backend cannot delete the cookie', async () => {
  api.getMe.mockResolvedValue(SARA)
  api.logout.mockRejectedValue(new Error('Cannot reach the server.'))
  render(<AuthProvider><LoginStatus /></AuthProvider>)

  fireEvent.click(await screen.findByText('Sara Haddad'))
  await Promise.resolve()

  expect(screen.getByText('Sara Haddad')).toBeTruthy()
})
