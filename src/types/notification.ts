export interface Notification {
  id: number
  userId: number
  title: string
  message: string
  isRead: boolean
  createdAt: string
}

export interface ActivityLog {
  id: number
  userId: number | null
  userName: string | null
  action: string
  entity: string | null
  entityId: number | null
  createdAt: string
}

export interface ReportSummary {
  totalRevenue: number
  activeBookings: number
  pendingBookings: number
  unpaidBookings: number
  bookingsToHandOver: number
  bookingsToReturn: number
  pendingPayments: number
  pendingVerifications: number
  totalCustomers: number
  verifiedCustomers: number
  totalCars: number
  carsRentedNow: number
  carsUnderMaintenance: number
  revenueByMonth: { month: string; amount: number }[]
  bookingsByStatus: { status: string; count: number }[]
  topCars: { carName: string; bookings: number; revenue: number }[]
  categoryShare: { category: string; count: number }[]
}
