import { USE_MOCKS, apiRequest, mock } from './client'
import { db, expireHolds, isUserVerified, requireAdmin } from './mockDb'
import type { ReportSummary } from '../types/notification'

export function getReportSummary(): Promise<ReportSummary> {
  if (USE_MOCKS)
    return mock(() => {
      requireAdmin()
      expireHolds()
      const d = db()
      const paid = d.payments.filter((p) => p.paymentStatus === 'Paid')
      const months: { month: string; amount: number }[] = []
      for (let i = 5; i >= 0; i--) {
        const date = new Date()
        date.setDate(1)
        date.setMonth(date.getMonth() - i)
        const key = date.toISOString().slice(0, 7)
        months.push({
          month: date.toLocaleString('en', { month: 'short' }),
          amount: paid.filter((p) => p.createdAt.startsWith(key)).reduce((s, p) => s + p.amount, 0),
        })
      }
      const statusCounts = new Map<string, number>()
      d.bookings.forEach((b) => statusCounts.set(b.bookingStatus, (statusCounts.get(b.bookingStatus) ?? 0) + 1))
      const carStats = new Map<string, { bookings: number; revenue: number }>()
      d.bookings
        .filter((b) => b.bookingStatus !== 'Rejected' && b.bookingStatus !== 'Expired' && b.bookingStatus !== 'Cancelled')
        .forEach((b) =>
          b.items.forEach((i) => {
            const s = carStats.get(i.carName) ?? { bookings: 0, revenue: 0 }
            s.bookings += 1
            s.revenue += i.itemTotal
            carStats.set(i.carName, s)
          }),
        )
      const categoryCounts = new Map<string, number>()
      d.cars.forEach((c) => {
        const name = d.categories.find((x) => x.id === c.categoryId)?.name ?? 'Uncategorised'
        categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + 1)
      })
      return {
        totalRevenue: paid.reduce((s, p) => s + p.amount, 0),
        activeBookings: d.bookings.filter((b) => b.bookingStatus === 'Approved').length,
        pendingBookings: d.bookings.filter((b) => b.bookingStatus === 'Pending').length,
        pendingVerifications:
          d.userDocuments.filter((x) => x.verificationStatus === 'Pending').length +
          d.companyDocuments.filter((x) => x.verificationStatus === 'Pending').length,
        totalCustomers: d.users.filter((u) => u.role === 'Customer').length,
        totalCars: d.cars.length,
        carsUnderMaintenance: d.cars.filter((c) => c.carStatus === 'Under Maintenance').length,
        revenueByMonth: months,
        bookingsByStatus: [...statusCounts].map(([status, count]) => ({ status, count })),
        topCars: [...carStats].map(([carName, s]) => ({ carName, ...s })).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
        categoryShare: [...categoryCounts].map(([category, count]) => ({ category, count })),
        verifiedCustomers: d.users.filter((u) => u.role === 'Customer' && isUserVerified(u.id)).length,
      }
    })
  return apiRequest('/reports/summary')
}
