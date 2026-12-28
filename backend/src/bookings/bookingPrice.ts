const ONE_DAY = 24 * 60 * 60 * 1000

export interface CarPrice {
  daily_price: string
  weekly_price: string | null
  monthly_price: string | null
}

// Counts the rental days. A started day counts as a full day.
function countDays(startDate: string, endDate: string): number {
  return Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / ONE_DAY)
}

// Calculates the price: full months first, then full weeks, then the days that are left, plus the delivery
// fee.
export function calculateRentalPrice(car: CarPrice, startDate: string, endDate: string, deliveryFee: number): number {
  let remainingDays = countDays(startDate, endDate)
  let total = 0

  const dailyPrice = Number(car.daily_price)
  const weeklyPrice = car.weekly_price === null ? null : Number(car.weekly_price)
  const monthlyPrice = car.monthly_price === null ? null : Number(car.monthly_price)

  if (monthlyPrice !== null && monthlyPrice < dailyPrice * 30) {
    const months = Math.floor(remainingDays / 30)
    total += months * monthlyPrice
    remainingDays -= months * 30
  }

  if (weeklyPrice !== null && weeklyPrice < dailyPrice * 7) {
    const weeks = Math.floor(remainingDays / 7)
    total += weeks * weeklyPrice
    remainingDays -= weeks * 7
  }

  total += remainingDays * dailyPrice

  return Math.round((total + deliveryFee) * 100) / 100
}
