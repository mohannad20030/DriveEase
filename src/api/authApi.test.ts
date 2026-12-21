/**
 * SCRUM-40: how the website talks to the real login API: it keeps the token
 * after logging in, sends it with later requests, and forgets it on logout or
 * when the server says it is no longer valid (expired).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getToken, setToken } from './client'
import { getMe, login, logout, register } from './authApi'

const fetchMock = vi.fn<typeof fetch>()

const answer = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

const sentTo = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call]
  return { url: String(url), method: init?.method, headers: init?.headers as Record<string, string>, body: init?.body }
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
  it('logs in with POST /auth/login and keeps the token', async () => {
    fetchMock.mockReturnValue(answer(200, { token: 'abc.def.ghi', user: { id: 7, role: 'Customer' } }))

    const result = await login({ email: 'sara@example.com', password: 'Secret123' })

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/login', method: 'POST' })
    expect(JSON.parse(String(sentTo().body))).toEqual({ email: 'sara@example.com', password: 'Secret123' })
    expect(result.user.id).toBe(7)
    expect(getToken()).toBe('abc.def.ghi')
  })

  it('registers with POST /auth/register and keeps the token', async () => {
    fetchMock.mockReturnValue(answer(201, { token: 'new.token.x', user: { id: 8 } }))

    await register({
      fullName: 'Sara',
      email: 'sara@example.com',
      phone: '',
      password: 'Secret123',
      customerType: 'Individual',
    })

    expect(sentTo().url).toBe('http://api.test/api/auth/register')
    expect(getToken()).toBe('new.token.x')
  })

  it('sends the kept token with later requests', async () => {
    setToken('abc.def.ghi')
    fetchMock.mockReturnValue(answer(200, { id: 7 }))

    await getMe()

    expect(sentTo()).toMatchObject({ url: 'http://api.test/api/auth/me', method: 'GET' })
    expect(sentTo().headers.Authorization).toBe('Bearer abc.def.ghi')
  })

  it('forgets the token on logout', () => {
    setToken('abc.def.ghi')

    logout()

    expect(getToken()).toBeNull()
  })

  it('forgets an expired token when the server answers 401', async () => {
    setToken('expired.token.x')
    fetchMock.mockReturnValue(answer(401, { error: 'Your session has expired. Please log in again.' }))

    await expect(getMe()).rejects.toMatchObject({
      status: 401,
      message: 'Your session has expired. Please log in again.',
    })
    expect(getToken()).toBeNull()
  })

  it('keeps no token after a failed login, and passes on the message', async () => {
    fetchMock.mockReturnValue(answer(401, { error: 'Incorrect email or password.' }))

    const failure = login({ email: 'sara@example.com', password: 'nope' })

    await expect(failure).rejects.toBeInstanceOf(ApiError)
    await expect(failure).rejects.toMatchObject({ message: 'Incorrect email or password.' })
    expect(getToken()).toBeNull()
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
