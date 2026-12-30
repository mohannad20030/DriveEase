import { useContext } from 'react'
import { FavoritesContext, type FavoritesContextValue } from '../context/FavoritesContext'

// Gives a component the favorite cars, and the function to add or remove one.
export function useFavorites(): FavoritesContextValue {
  const value = useContext(FavoritesContext)
  if (!value) throw new Error('useFavorites must be used inside <FavoritesProvider>.')
  return value
}
