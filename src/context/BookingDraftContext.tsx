import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Car } from '../types/car'
import type { DraftItem } from '../types/booking'
import { useAuth } from '../hooks/useAuth'
import { addDays, toDateTimeInput } from '../utils/formatDate'

const STORAGE_KEY = 'driveease-booking-draft'
const OWNER_KEY = 'driveease-booking-draft-owner'

export interface BookingDraftValue {
  items: DraftItem[]
  addCar: (car: Car, dates?: { startDate: string; endDate: string }) => void
  updateItem: (key: string, changes: Partial<DraftItem>) => void
  removeItem: (key: string) => void
  clear: () => void
  hasCar: (carId: number) => boolean
}

export const BookingDraftContext = createContext<BookingDraftValue | null>(null)

// Reads the saved booking from the browser.
function load(): DraftItem[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as DraftItem[]
  } catch {
    return []
  }
}

// Reads who the saved booking belongs to.
function loadOwner(): number | null {
  const raw = localStorage.getItem(OWNER_KEY)
  return raw ? Number(raw) : null
}

/** The "cart" of a booking request: one or more cars, each with its own dates and pickup choice. */
export function BookingDraftProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<DraftItem[]>(load)
  const { user, loading } = useAuth()
  const userId = user?.id ?? null
  const [ownerId, setOwnerId] = useState<number | null>(loadOwner)

  // A draft belongs to whoever built it (saved with it, so it survives a reload).
  // Keep a guest's draft when they log in, but empty it when someone logs out
  // or a different account logs in.
  if (!loading && userId !== ownerId) {
    if (ownerId !== null) setItems([])
    setOwnerId(userId)
  }

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    if (ownerId === null) localStorage.removeItem(OWNER_KEY)
    else localStorage.setItem(OWNER_KEY, String(ownerId))
  }, [items, ownerId])

  // Adds a car to the booking. The default is 3 days, starting tomorrow at 10:00.
  const addCar = useCallback((car: Car, dates?: { startDate: string; endDate: string }) => {
    const start = addDays(new Date(), 1)
    start.setHours(10, 0, 0, 0)
    setItems((current) => [
      ...current,
      {
        key: `${car.id}-${Date.now()}`,
        carId: car.id,
        carName: `${car.brand} ${car.model}`,
        carImage: car.images.find((i) => i.isPrimary)?.imageUrl ?? car.images[0]?.imageUrl ?? null,
        dailyPrice: car.dailyPrice,
        weeklyPrice: car.weeklyPrice,
        monthlyPrice: car.monthlyPrice,
        startDate: dates?.startDate ?? toDateTimeInput(start),
        endDate: dates?.endDate ?? toDateTimeInput(addDays(start, 3)),
        pickupType: 'Office',
        deliveryAddress: '',
        driverUserIds: [],
      },
    ])
  }, [])

  // Changes one car of the booking.
  const updateItem = useCallback((key: string, changes: Partial<DraftItem>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)))
  }, [])

  // Removes one car from the booking.
  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((item) => item.key !== key))
  }, [])

  // Empties the booking.
  const clear = useCallback(() => {
    // Save right away too, so a reload or closed tab straight after booking can't bring the old draft back.
    localStorage.setItem(STORAGE_KEY, '[]')
    setItems([])
  }, [])
  // Checks if this car is already in the booking.
  const hasCar = useCallback((carId: number) => items.some((i) => i.carId === carId), [items])

  const value = useMemo(() => ({ items, addCar, updateItem, removeItem, clear, hasCar }), [items, addCar, updateItem, removeItem, clear, hasCar])
  return <BookingDraftContext.Provider value={value}>{children}</BookingDraftContext.Provider>
}
