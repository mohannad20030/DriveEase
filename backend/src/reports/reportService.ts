import {
  countBookingsByStatus,
  countCarsByCategory,
  findRevenueOfLastSixMonths,
  findTopCars,
  findTotals,
  type CategoryCount,
  type MonthRevenue,
  type ReportTotals,
  type StatusCount,
  type TopCar,
} from './reportRepository.js'

export interface ReportSummary extends ReportTotals {
  revenueByMonth: MonthRevenue[]
  bookingsByStatus: StatusCount[]
  topCars: TopCar[]
  categoryShare: CategoryCount[]
}

// Gets the 5 results one after the other and puts them in one answer.
export async function getReportSummary(): Promise<ReportSummary> {
  const totals = await findTotals()
  const revenueByMonth = await findRevenueOfLastSixMonths()
  const bookingsByStatus = await countBookingsByStatus()
  const topCars = await findTopCars()
  const categoryShare = await countCarsByCategory()

  return { ...totals, revenueByMonth, bookingsByStatus, topCars, categoryShare }
}
