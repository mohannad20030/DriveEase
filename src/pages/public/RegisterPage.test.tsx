/** SCRUM-36: the registration form's checks, what it sends, and how it shows server errors. */
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { fakeAuth, renderPage } from '../../test/renderWithAuth'
import type { User } from '../../types/user'
import RegisterPage from './RegisterPage'

afterEach(cleanup)

function setup() {
  const register = vi.fn<(input: unknown) => Promise<User>>().mockResolvedValue({ id: 7 } as User)
  renderPage(<RegisterPage />, { path: '/register', auth: fakeAuth({ register }) })
  return { register, user: userEvent.setup() }
}

const field = (label: RegExp) => screen.getByLabelText(label)
const submit = () => screen.getByRole('button', { name: 'Create account' })

async function fillIndividual(user: ReturnType<typeof userEvent.setup>, overrides: Record<string, string> = {}) {
  const values = {
    name: 'Sara Haddad',
    email: 'sara@example.com',
    phone: '+961 70 123 456',
    password: 'Secret123',
    confirm: 'Secret123',
    ...overrides,
  }
  if (values.name) await user.type(field(/^Full name/), values.name)
  if (values.email) await user.type(field(/^Email/), values.email)
  if (values.phone) await user.type(field(/^Phone/), values.phone)
  if (values.password) await user.type(field(/^Password/), values.password)
  if (values.confirm) await user.type(field(/^Confirm password/), values.confirm)
}

describe('RegisterPage', () => {
  it('shows an error under every required field when sent empty, and sends nothing', async () => {
    const { register, user } = setup()

    await user.click(submit())

    expect(screen.getByText('Enter your full name.')).toBeTruthy()
    expect(screen.getByText('Enter a valid email.')).toBeTruthy()
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy()
    expect(field(/^Email/).getAttribute('aria-invalid')).toBe('true')
    expect(register).not.toHaveBeenCalled()
  })

  it.each([
    [{ email: 'sara@example' }, 'Enter a valid email.'],
    [{ phone: 'abc' }, 'Enter a valid phone number.'],
    [{ password: 'onlyletters', confirm: 'onlyletters' }, 'Use both letters and numbers.'],
    [{ password: 'short1', confirm: 'short1' }, 'Use at least 8 characters.'],
    [{ confirm: 'Different123' }, 'Passwords don’t match.'],
  ])('refuses %j', async (overrides, message) => {
    const { register, user } = setup()

    await fillIndividual(user, overrides)
    await user.click(submit())

    expect(screen.getByText(message)).toBeTruthy()
    expect(register).not.toHaveBeenCalled()
  })

  it('clears a field’s error as soon as the user types in it', async () => {
    const { user } = setup()
    await user.click(submit())

    await user.type(field(/^Email/), 's')

    expect(screen.queryByText('Enter a valid email.')).toBeNull()
  })

  it('registers an individual and goes to the documents page', async () => {
    const { register, user } = setup()

    await fillIndividual(user)
    await user.click(submit())

    expect(register).toHaveBeenCalledWith({
      fullName: 'Sara Haddad',
      email: 'sara@example.com',
      phone: '+961 70 123 456',
      password: 'Secret123',
      customerType: 'Individual',
      companyName: undefined,
      registrationNumber: undefined,
    })
    expect(await screen.findByTestId('current-path')).toHaveProperty('textContent', '/dashboard/documents')
  })

  it('lets the phone be left empty', async () => {
    const { register, user } = setup()

    await fillIndividual(user, { phone: '' })
    await user.click(submit())

    expect(register).toHaveBeenCalledWith(expect.objectContaining({ phone: '' }))
  })

  it('shows the company fields only for a company account', async () => {
    const { user } = setup()
    expect(screen.queryByLabelText(/^Company name/)).toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Company' }))

    expect(field(/^Company name/)).toBeTruthy()
    expect(field(/^Registration no/)).toBeTruthy()
    expect(field(/^Manager full name/)).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Company' }).getAttribute('aria-checked')).toBe('true')
  })

  it('requires a company name for a company account', async () => {
    const { register, user } = setup()
    await user.click(screen.getByRole('radio', { name: 'Company' }))

    await user.type(field(/^Manager full name/), 'Karim Saad')
    await user.type(field(/^Email/), 'karim@fast.com')
    await user.type(field(/^Password/), 'Secret123')
    await user.type(field(/^Confirm password/), 'Secret123')
    await user.click(submit())

    expect(screen.getByText('Enter your company name.')).toBeTruthy()
    expect(register).not.toHaveBeenCalled()
  })

  it('registers a company with its company details', async () => {
    const { register, user } = setup()
    await user.click(screen.getByRole('radio', { name: 'Company' }))

    await user.type(field(/^Company name/), 'Fast Logistics')
    await user.type(field(/^Registration no/), 'RN-55')
    await user.type(field(/^Manager full name/), 'Karim Saad')
    await user.type(field(/^Email/), 'karim@fast.com')
    await user.type(field(/^Password/), 'Secret123')
    await user.type(field(/^Confirm password/), 'Secret123')
    await user.click(submit())

    expect(register).toHaveBeenCalledWith(
      expect.objectContaining({ customerType: 'Company', companyName: 'Fast Logistics', registrationNumber: 'RN-55' }),
    )
  })

  it('shows the server’s message and its per-field error (email already registered)', async () => {
    const { register, user } = setup()
    register.mockRejectedValue(
      new ApiError(409, 'An account with this email already exists.', { email: 'This email is already registered.' }),
    )

    await fillIndividual(user)
    await user.click(submit())

    expect((await screen.findByRole('alert')).textContent).toBe('An account with this email already exists.')
    expect(screen.getByText('This email is already registered.')).toBeTruthy()
    expect(screen.queryByTestId('current-path')).toBeNull()
  })

  it('shows a message when the server can’t be reached', async () => {
    const { register, user } = setup()
    register.mockRejectedValue(new ApiError(0, 'Cannot reach the server. Check your connection and try again.'))

    await fillIndividual(user)
    await user.click(submit())

    expect((await screen.findByRole('alert')).textContent).toContain('Cannot reach the server')
  })
})
