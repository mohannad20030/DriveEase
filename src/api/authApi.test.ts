/**
 * How the website talks to the real login API. The login is kept in an httpOnly cookie, so the website
 * never sees the token. It only asks the browser to send the cookie with every request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, downloadFile } from './client'
import { getMe, login, logout, register } from './authApi'

const fetchMock = vi.fn<typeof fetch>()

const answer = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

const sentTo = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call]
  return { url: String(url), method: init?.method, credentials: init?.credentials, headers: init?.headers, body: init?.body }
}

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('authApi with the real server', () => {
  it('logs in with POST /auth/login and saves nothing in localStorage', async () => {
    fetchMock.mockReturnValue(answer(200, { user: { id: 7, role: 'Customer' } }))

    const result = await login({ email: 'sara@example.com', password: 'Secret123' })

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/login', method: 'POST', credentials: 'include' })
    expect(JSON.parse(String(sentTo().body))).toEqual({ email: 'sara@example.com', password: 'Secret123' })
    expect(result.user.id).toBe(7)
    expect(localStorage.length).toBe(0)
  })

  it('registers with POST /auth/register and saves nothing in localStorage', async () => {
    fetchMock.mockReturnValue(answer(201, { user: { id: 8 } }))

    await register({ fullName: 'Sara', email: 'sara@example.com', phone: '', password: 'Secret123', customerType: 'Individual' })

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/register', credentials: 'include' })
    expect(localStorage.length).toBe(0)
  })

  it('sends the cookie, and no token, with later requests', async () => {
    fetchMock.mockReturnValue(answer(200, { id: 7 }))

    await getMe()

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/me', method: 'GET', credentials: 'include', headers: {} })
  })

  it('sends the cookie when it opens a private file', async () => {
    fetchMock.mockReturnValue(answer(200, {}))

    await downloadFile('/documents/5')

    expect(sentTo().credentials).toBe('include')
  })

  it('asks the backend to delete the cookie on logout', async () => {
    fetchMock.mockReturnValue(answer(200, { message: 'Logged out successfully.' }))

    await logout()

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/logout', method: 'POST', credentials: 'include' })
  })

  it('passes on the message after a failed login', async () => {
    fetchMock.mockReturnValue(answer(401, { error: 'Incorrect email or password.' }))

    const failure = login({ email: 'sara@example.com', password: 'nope' })

    await expect(failure).rejects.toBeInstanceOf(ApiError)
    await expect(failure).rejects.toMatchObject({ status: 401, message: 'Incorrect email or password.' })
  })

  it('passes on per-field errors from the server', async () => {
    fetchMock.mockReturnValue(
      answer(409, { error: 'An account with this email already exists.', details: { email: 'This email is already registered.' } }),
    )

    await expect(
      register({ fullName: 'Sara', email: 'sara@example.com', phone: '', password: 'Secret123', customerType: 'Individual' }),
    ).rejects.toMatchObject({ status: 409, details: { email: 'This email is already registered.' } })
  })
})
