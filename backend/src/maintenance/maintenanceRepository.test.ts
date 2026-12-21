import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}))

vi.mock('../db/database.js', () => ({
  pool: {
    query: mockQuery,
  },
}))

import { isCarAvailable } from './maintenanceRepository.js'

describe('isCarAvailable', () => {
  beforeEach(() => {
    mockQuery.mockReset()
  })

  it('returns true when the database says the car is available', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: true }],
    })

    const result = await isCarAvailable(
      1,
      '2026-12-22',
      '2026-12-25'
    )

    expect(result).toBe(true)
  })

  it('returns false when the database says the car is unavailable', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: false }],
    })

    const result = await isCarAvailable(
      1,
      '2026-12-22',
      '2026-12-25'
    )

    expect(result).toBe(false)
  })

  it('checks booking and maintenance conflicts using the requested dates', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ is_available: true }],
    })

    await isCarAvailable(1, '2026-12-22', '2026-12-25')

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("item_status IN ('Pending', 'Approved')"),
      [1, '2026-12-22', '2026-12-25']
    )

    expect(mockQuery.mock.calls[0][0]).toContain('maintenance')
    expect(mockQuery.mock.calls[0][0]).toContain(
      "maintenance_status IN ('Scheduled', 'In Progress')"
    )
  })
})