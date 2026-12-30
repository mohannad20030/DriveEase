import { createContext, useCallback, useMemo, type ReactNode } from 'react'
import { addFavorite, listFavorites, removeFavorite } from '../api/favoriteApi'
import { useAuth } from '../hooks/useAuth'
import { useFetch } from '../hooks/useFetch'
import type { Car } from '../types/car'

export interface FavoritesContextValue {
  cars: Car[]
  loading: boolean
  error: string | null
  reload: () => void
  isFavorite: (carId: number) => boolean
  toggleFavorite: (car: Car) => Promise<boolean>
}

export const FavoritesContext = createContext<FavoritesContextValue | null>(null)

const NO_CARS: Car[] = []

// Remembers the favorite cars of the customer, and shares them with the whole website.
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const isCustomer = user?.role === 'Customer'
  const favorites = useFetch(async () => (isCustomer ? listFavorites() : NO_CARS), [user?.id])
  const { data, loading, error, reload, refresh } = favorites
  const cars = data ?? NO_CARS

  // Checks if the car is in the favorites.
  const isFavorite = useCallback((carId: number) => cars.some((car) => car.id === carId), [cars])

  // Adds the car to the favorites, or removes it. Returns true if it was added.
  const toggleFavorite = useCallback(
    async (car: Car) => {
      const shouldAdd = !isFavorite(car.id)
      if (shouldAdd) {
        await addFavorite(car.id)
      } else {
        await removeFavorite(car.id)
      }
      await refresh()
      return shouldAdd
    },
    [isFavorite, refresh],
  )

  const value = useMemo<FavoritesContextValue>(
    () => ({ cars, loading, error, reload, isFavorite, toggleFavorite }),
    [cars, loading, error, reload, isFavorite, toggleFavorite],
  )

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}
