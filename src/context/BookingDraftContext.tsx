import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Car } from '../types/car'
import type { DraftItem } from '../types/booking'
import { addDays, toDateTimeInput } from '../utils/formatDate'

const STORAGE_KEY = 'driveease-booking-draft'

export interface BookingDraftValue {
  items: DraftItem[]
  addCar: (car: Car, dates?: { startDate: string; endDate: string }) => void
  updateItem: (key: string, changes: Partial<DraftItem>) => void
  removeItem: (key: string) => void
  clear: () => void
  hasCar: (carId: number) => boolean
}

export const BookingDraftContext = createContext<BookingDraftValue | null>(null)

function load(): DraftItem[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as DraftItem[]
  } catch {
    return []
  }
}

/** The "cart" of a booking request: one or more cars, each with its own dates and pickup choice. */
export function BookingDraftProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<DraftItem[]>(load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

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

  const updateItem = useCallback((key: string, changes: Partial<DraftItem>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)))
  }, [])

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((item) => item.key !== key))
  }, [])

  const clear = useCallback(() => setItems([]), [])
  const hasCar = useCallback((carId: number) => items.some((i) => i.carId === carId), [items])

  const value = useMemo(() => ({ items, addCar, updateItem, removeItem, clear, hasCar }), [items, addCar, updateItem, removeItem, clear, hasCar])
  return <BookingDraftContext.Provider value={value}>{children}</BookingDraftContext.Provider>
}
