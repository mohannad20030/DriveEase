import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../hooks/useAuth'
import { useFavorites } from '../../hooks/useFavorites'
import { useToast } from '../../hooks/useToast'
import type { Car } from '../../types/car'

// The heart button that adds a car to the favorites or removes it. Visitors go to the login page first.
export default function FavoriteButton({ car }: { car: Car }) {
  const { user, isAdmin } = useAuth()
  const { isFavorite, toggleFavorite } = useFavorites()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [saving, setSaving] = useState(false)

  if (isAdmin) return null

  const name = `${car.brand} ${car.model}`
  const saved = isFavorite(car.id)

  // Saves the change, or opens the login page if nobody is logged in.
  const onClick = async () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } })
      return
    }

    setSaving(true)
    try {
      const wasAdded = await toggleFavorite(car)
      toast.show(wasAdded ? `${name} added to your favorites.` : `${name} removed from your favorites.`)
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <button
      type="button"
      className={`favorite-btn ${saved ? 'saved' : ''}`}
      aria-pressed={saved}
      aria-label={`${name}: ${saved ? 'remove from favorites' : 'add to favorites'}`}
      disabled={saving}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z" />
      </svg>
    </button>
  )
}
