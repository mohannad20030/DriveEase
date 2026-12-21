/** SCRUM-40: the login form's checks and where it sends each role after logging in. */
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { fakeAuth, renderPage } from '../../test/renderWithAuth'
import type { Role, User } from '../../types/user'
import LoginPage from './LoginPage'

afterEach(cleanup)

function setup(role: Role = 'Customer', state?: unknown) {
  const login = vi.fn<(input: unknown) => Promise<User>>().mockResolvedValue({ id: 1, role } as User)
  renderPage(<LoginPage />, { path: '/login', auth: fakeAuth({ login }), state })
  return { login, user: userEvent.setup() }
}

async function logIn(user: ReturnType<typeof userEvent.setup>, email = 'sara@example.com', password = 'Secret123') {
  if (email) await user.type(screen.getByLabelText(/^Email/), email)
  if (password) await user.type(screen.getByLabelText(/^Password/), password)
  await user.click(screen.getByRole('button', { name: 'Login' }))
}

describe('LoginPage', () => {
  it('asks for the email and password when they are empty, and sends nothing', async () => {
    const { login, user } = setup()

    await logIn(user, '', '')

    expect(screen.getByText('Enter your email.')).toBeTruthy()
    expect(screen.getByText('Enter your password.')).toBeTruthy()
    expect(login).not.toHaveBeenCalled()
  })

  it('sends the email and password', async () => {
    const { login, user } = setup()

    await logIn(user)

    expect(login).toHaveBeenCalledWith({ email: 'sara@example.com', password: 'Secret123' })
  })

  it('sends a customer to the customer dashboard', async () => {
    const { user } = setup('Customer')

    await logIn(user)

    expect((await screen.findByTestId('current-path')).textContent).toBe('/dashboard')
  })

  it('sends an admin to the admin dashboard', async () => {
    const { user } = setup('Admin')

    await logIn(user)

    expect((await screen.findByTestId('current-path')).textContent).toBe('/admin')
  })

  it('goes back to the page that asked for a login', async () => {
    const { user } = setup('Customer', { from: '/dashboard/bookings' })

    await logIn(user)

    expect((await screen.findByTestId('current-path')).textContent).toBe('/dashboard/bookings')
  })

  it('shows the server’s message for a wrong password and stays on the page', async () => {
    const { login, user } = setup()
    login.mockRejectedValue(new ApiError(401, 'Incorrect email or password.'))

    await logIn(user)

    expect((await screen.findByRole('alert')).textContent).toBe('Incorrect email or password.')
    expect(screen.queryByTestId('current-path')).toBeNull()
  })

  it('shows why a suspended account can’t log in', async () => {
    const { login, user } = setup()
    login.mockRejectedValue(new ApiError(403, 'This account is suspended. Contact support.'))

    await logIn(user)

    expect((await screen.findByRole('alert')).textContent).toBe('This account is suspended. Contact support.')
  })

  it('links to registration and to forgot password', () => {
    setup()

    expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/register')
    expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe('/forgot-password')
  })

  it('hides the demo accounts when using the real server', () => {
    setup()

    expect(screen.queryByText(/Demo mode/)).toBeNull()
  })
})
