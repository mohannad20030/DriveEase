import { useState } from 'react'
import type { BusyRange } from '../../api/carApi'

interface Props {
  schedule: BusyRange[]
}

// Shows one month, with the days when the car is busy.
export default function AvailabilityCalendar({ schedule }: Props) {
  const [currentMonth, setCurrentMonth] = useState(() => new Date())

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  // Finds the booking or maintenance on this day, if there is one.
  const isBusy = (day: number) => {
    const date = new Date(year, month, day)

    return schedule.find((range) => {
      const start = new Date(range.startDate)
      const end = new Date(range.endDate)

      return date >= new Date(start.getFullYear(), start.getMonth(), start.getDate())
        && date <= new Date(end.getFullYear(), end.getMonth(), end.getDate())
    })
  }

  const monthName = currentMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="availability-calendar">
      <div className="calendar-header">
        <button
          type="button"
          onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
          aria-label="Previous month"
        >
          ‹
        </button>

        <strong>{monthName}</strong>

        <button
          type="button"
          onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      <div className="calendar-grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span className="calendar-weekday" key={day}>{day}</span>
        ))}

        {Array.from({ length: firstDay }, (_, i) => (
          <span className="calendar-empty" key={`empty-${i}`} />
        ))}

        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1
          const busy = isBusy(day)

          return (
            <div
              className={`calendar-day ${busy ? `busy-${busy.reason.toLowerCase()}` : ''}`}
              key={day}
              title={busy ? busy.reason : 'Available'}
            >
              {day}
            </div>
          )
        })}
      </div>

      <div className="calendar-legend">
        <span><i className="legend-available" /> Available</span>
        <span><i className="legend-booked" /> Booked</span>
        <span><i className="legend-maintenance" /> Maintenance</span>
      </div>
    </div>
  )
}