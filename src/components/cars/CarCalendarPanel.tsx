import { useState } from 'react'
import type { BusyRange } from '../../api/carApi'
import { getCarCalendar } from '../../api/maintenanceApi'
import { useFetch } from '../../hooks/useFetch'
import type { CarCalendar } from '../../types/maintenance'
import { formatDateTime } from '../../utils/formatDate'
import ErrorMessage from '../common/ErrorMessage'
import Select, { type Option } from '../common/Select'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'
import AvailabilityCalendar from './AvailabilityCalendar'

interface CarCalendarPanelProps {
  carOptions: Option[]
  version: number
}

interface CalendarRow {
  key: string
  what: string
  startDate: string
  endDate: string
  status: string
}

// Puts the bookings and the maintenance of a car in one list, sorted by date.
function toRows(calendar: CarCalendar): CalendarRow[] {
  const bookingRows = calendar.bookings.map((booking) => ({
    key: `booking-${booking.bookingId}-${booking.startDate}`,
    what: `Booking #${booking.bookingId} · ${booking.customerName}`,
    startDate: booking.startDate,
    endDate: booking.endDate,
    status: booking.itemStatus,
  }))

  const maintenanceRows = calendar.maintenance.map((maintenance) => ({
    key: `maintenance-${maintenance.id}`,
    what: maintenance.description ? `Maintenance · ${maintenance.description}` : 'Maintenance',
    startDate: maintenance.startDate,
    endDate: maintenance.endDate,
    status: maintenance.maintenanceStatus,
  }))

  const allRows = [...bookingRows, ...maintenanceRows]
  return allRows.sort((first, second) => first.startDate.localeCompare(second.startDate))
}

// Prepares the busy dates for the calendar.
function toBusyRanges(calendar: CarCalendar): BusyRange[] {
  const maintenanceRanges = calendar.maintenance.map(({ startDate, endDate }) => ({
    startDate,
    endDate,
    reason: 'Maintenance' as const,
  }))
  const bookingRanges = calendar.bookings.map(({ startDate, endDate }) => ({
    startDate,
    endDate,
    reason: 'Booked' as const,
  }))
  return [...maintenanceRanges, ...bookingRanges]
}

// The admin chooses a car and sees when it is busy.
export default function CarCalendarPanel({ carOptions, version }: CarCalendarPanelProps) {
  const [carId, setCarId] = useState('')

  const calendar = useFetch(async () => {
    if (!carId) return null
    return getCarCalendar(Number(carId))
  }, [carId, version])

  const chosenCarIsLoaded = calendar.data !== null && String(calendar.data.carId) === carId

  return (
    <section className="panel car-calendar">
      <h2 className="panel-title">Car calendar</h2>
      <Select
        label="Show the calendar of"
        placeholder="Choose a car"
        value={carId}
        options={carOptions}
        onChange={(event) => setCarId(event.target.value)}
      />
      {calendar.error && <ErrorMessage message={calendar.error} onRetry={calendar.reload} />}
      {!calendar.error && calendar.data && chosenCarIsLoaded && (
        <div className="grid-2">
          <AvailabilityCalendar key={carId} schedule={toBusyRanges(calendar.data)} />
          <Table
            rows={toRows(calendar.data)}
            rowKey={(row) => row.key}
            emptyText="This car has no open bookings or maintenance."
            columns={[
              { key: 'what', header: 'What', render: (row) => <span className="strong">{row.what}</span> },
              { key: 'from', header: 'From', render: (row) => formatDateTime(row.startDate) },
              { key: 'to', header: 'To', render: (row) => formatDateTime(row.endDate) },
              { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
            ]}
          />
        </div>
      )}
    </section>
  )
}
