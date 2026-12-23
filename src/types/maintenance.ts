export type MaintenanceStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled'

export interface Maintenance {
  id: number
  carId: number
  carName: string
  startDate: string
  endDate: string
  description: string | null
  maintenanceStatus: MaintenanceStatus
}

export type MaintenanceInput = Omit<Maintenance, 'id' | 'carName'>

export interface CarBooking {
  bookingId: number
  customerName: string
  startDate: string
  endDate: string
  itemStatus: string
}

export interface CarCalendar {
  carId: number
  carName: string
  bookings: CarBooking[]
  maintenance: Maintenance[]
}
