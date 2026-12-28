/** Test helper: renders a page inside a router, with a fake login context. */
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../context/AuthContext'

/** Shows the address the page navigated to, so tests can check redirects. */
function CurrentPath() {
  const location = useLocation()
  return <p data-testid="current-path">{location.pathname}</p>
}

// Makes a fake login for the tests.
export function fakeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    loading: false,
    isAdmin: false,
    isCompanyManager: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser: vi.fn(),
    ...overrides,
  }
}

// Shows a page in a test, with a fake login.
export function renderPage(
  page: ReactNode,
  { path, auth, state }: { path: string; auth: AuthContextValue; state?: unknown },
) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
