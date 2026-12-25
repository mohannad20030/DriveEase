import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../api/client'
import { useLiveFetch } from './useLiveFetch'

let unread = 3
const loadCount = vi.fn(async () => unread)

beforeEach(() => {
  unread = 3
  loadCount.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useLiveFetch', () => {
  it('updates right after something is saved, without a page refresh', async () => {
    const { result } = renderHook(() => useLiveFetch(loadCount))
    await waitFor(() => expect(result.current.data).toBe(3))

    unread = 2
    await act(() => apiRequest('/documents/admin/documents/review', { method: 'POST' }))

    await waitFor(() => expect(result.current.data).toBe(2))
  })

  it('updates by itself every 5 seconds', async () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useLiveFetch(loadCount))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current.data).toBe(3)

    unread = 4
    await act(() => vi.advanceTimersByTimeAsync(5_000))

    expect(result.current.data).toBe(4)
  })

  it('waits for a slow answer before it asks again', async () => {
    vi.useFakeTimers()
    renderHook(() => useLiveFetch(loadCount))
    await act(() => vi.advanceTimersByTimeAsync(0))

    loadCount.mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(9), 12_000)))
    await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(loadCount).toHaveBeenCalledTimes(2)

    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(loadCount).toHaveBeenCalledTimes(3)
  })

  it('does not update when something is only read', async () => {
    const { result } = renderHook(() => useLiveFetch(loadCount))
    await waitFor(() => expect(result.current.data).toBe(3))

    await act(() => apiRequest('/cars'))

    expect(loadCount).toHaveBeenCalledTimes(1)
  })

  it('stops when the page is closed', async () => {
    vi.useFakeTimers()
    const { unmount } = renderHook(() => useLiveFetch(loadCount))
    await act(() => vi.advanceTimersByTimeAsync(0))

    unmount()
    await vi.advanceTimersByTimeAsync(60_000)

    expect(loadCount).toHaveBeenCalledTimes(1)
  })
})
