import { DELIVERY_FEE } from './constants'

const DAY_MS = 24 * 60 * 60 * 1000

export interface PriceBreakdown {
  days: number
  months: number
  weeks: number
  remainingDays: number
  rentalTotal: number
  deliveryFee: number
  total: number
}

/** Number of rental days, rounding any started day up. Returns 0 for invalid ranges. */
export function rentalDays(start: string, end: string): number {
  const ms = new Date(end).getTime() - new Date(start).getTime()
  if (!Number.isFinite(ms) || ms <= 0) return 0
  return Math.ceil(ms / DAY_MS)
}

/**
 * Uses the cheapest combination the car offers: full months at the monthly
 * price, then full weeks at the weekly price, then the remaining days.
 */
export function calculateRentalPrice(
  prices: { dailyPrice: number; weeklyPrice: number | null; monthlyPrice: number | null },
  start: string,
  end: string,
  withDelivery = false,
): PriceBreakdown {
  const days = rentalDays(start, end)
  let rest = days
  let months = 0
  let weeks = 0

  if (prices.monthlyPrice && prices.monthlyPrice < prices.dailyPrice * 30) {
    months = Math.floor(rest / 30)
    rest -= months * 30
  }
  if (prices.weeklyPrice && prices.weeklyPrice < prices.dailyPrice * 7) {
    weeks = Math.floor(rest / 7)
    rest -= weeks * 7
  }

  const rentalTotal =
    months * (prices.monthlyPrice ?? 0) + weeks * (prices.weeklyPrice ?? 0) + rest * prices.dailyPrice
  const deliveryFee = withDelivery && days > 0 ? DELIVERY_FEE : 0

  return {
    days,
    months,
    weeks,
    remainingDays: rest,
    rentalTotal: Math.round(rentalTotal * 100) / 100,
    deliveryFee,
    total: Math.round((rentalTotal + deliveryFee) * 100) / 100,
  }
}

// Checks if two periods have days in common.
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd)
}
