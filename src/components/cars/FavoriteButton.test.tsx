import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addFavorite, listFavorites, removeFavorite } from '../../api/favoriteApi'
import { AuthContext, type AuthContextValue } from '../../context/AuthContext'
import { FavoritesProvider } from '../../context/FavoritesContext'
import { ToastProvider } from '../../context/ToastContext'
import type { Car } from '../../types/car'
import type { User } from '../../types/user'
import FavoriteButton from './FavoriteButton'

vi.mock('../../api/favoriteApi')

const kia = { id: 1, brand: 'Kia', model: 'Rio' } as Car

function renderButton(role: 'Customer' | 'Admin' | null) {
  const user = role ? ({ id: 1, role } as User) : null
  render(
    <MemoryRouter initialEntries={['/cars']}>
      <ToastProvider>
        <AuthContext.Provider value={{ user, isAdmin: role === 'Admin' } as AuthContextValue}>
          <FavoritesProvider>
            <Routes>
              <Route path="/cars" element={<FavoriteButton car={kia} />} />
              <Route path="/login" element={<p>Login page</p>} />
            </Routes>
          </FavoritesProvider>
        </AuthContext.Provider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

beforeEach(() => {
  vi.resetAllMocks()
})

it('adds a car to the favorites, then removes it', async () => {
  vi.mocked(listFavorites).mockResolvedValueOnce([]).mockResolvedValueOnce([kia]).mockResolvedValueOnce([])
  renderButton('Customer')

  await userEvent.click(await screen.findByRole('button', { name: 'Kia Rio: add to favorites' }))
  expect(addFavorite).toHaveBeenCalledWith(1)

  await userEvent.click(await screen.findByRole('button', { name: 'Kia Rio: remove from favorites' }))
  expect(removeFavorite).toHaveBeenCalledWith(1)
  expect(await screen.findByRole('button', { name: 'Kia Rio: add to favorites' })).toBeTruthy()
})

it('sends visitors to the login page', async () => {
  renderButton(null)
  await userEvent.click(screen.getByRole('button'))
  expect(screen.getByText('Login page')).toBeTruthy()
  expect(listFavorites).not.toHaveBeenCalled()
})

it('is hidden for admins', () => {
  renderButton('Admin')
  expect(screen.queryByRole('button')).toBeNull()
})
