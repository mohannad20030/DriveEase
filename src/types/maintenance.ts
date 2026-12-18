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
