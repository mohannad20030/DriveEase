
import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}))

vi.mock('../db/database.js', () => ({
  pool: {
    query: mockQuery,
  },
}))

import { isCarAvailable, getCarSchedule } from './maintenanceRepository.js'

describe('maintenanceRepository', () => {
  beforeEach(() => {
    mockQuery.mockReset()
  })

  it('returns true when the database says the car is available', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: true }],
    })

    const result = await isCarAvailable(1, '2026-12-22', '2026-12-25')

    expect(result).toBe(true)
  })

  it('returns false when the database says the car is unavailable', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: false }],
    })

    const result = await isCarAvailable(1, '2026-12-22', '2026-12-25')

    expect(result).toBe(false)
  })

  it('checks booking and maintenance conflicts', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: true }],
    })

    await isCarAvailable(1, '2026-12-22', '2026-12-25')

    expect(mockQuery.mock.calls[0][0]).toContain("item_status IN ('Pending', 'Approved', 'Active')")
    expect(mockQuery.mock.calls[0][0]).toContain("maintenance_status IN ('Scheduled', 'In Progress')")
  })

  it('returns booked and maintenance periods for a car', async () => {
    const busyRanges = [
      {
        startDate: '2026-12-22T10:00:00.000Z',
        endDate: '2026-12-24T10:00:00.000Z',
        reason: 'Booked',
      },
      {
        startDate: '2026-12-25T10:00:00.000Z',
        endDate: '2026-12-26T10:00:00.000Z',
        reason: 'Maintenance',
      },
    ]

    mockQuery.mockResolvedValueOnce({ rows: busyRanges })

    const result = await getCarSchedule(1)

    expect(result).toEqual(busyRanges)
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('UNION ALL'),
      [1]
    )
  })

  it('returns an empty array when the car has no busy periods', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] })

    const result = await getCarSchedule(1)

    expect(result).toEqual([])
  })
})
