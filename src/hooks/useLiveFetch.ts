import { useEffect, type DependencyList } from 'react'
import { DATA_CHANGED } from '../api/client'
import { useFetch, type FetchState } from './useFetch'

const FIVE_SECONDS = 5_000

// Like useFetch, but it also refreshes every 5 seconds and after every change.
export function useLiveFetch<T>(loader: () => Promise<T>, deps: DependencyList = []): FetchState<T> {
  const result = useFetch(loader, deps)
  const { refresh } = result

  useEffect(() => {
    let isRefreshing = false

    // Refreshes only if the page is open on the screen and no other refresh is running.
    const refreshIfVisible = async () => {
      if (document.hidden || isRefreshing) return
      isRefreshing = true
      await refresh()
      isRefreshing = false
    }

    const timer = setInterval(refreshIfVisible, FIVE_SECONDS)
    document.addEventListener('visibilitychange', refreshIfVisible)
    window.addEventListener(DATA_CHANGED, refresh)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfVisible)
      window.removeEventListener(DATA_CHANGED, refresh)
    }
  }, [refresh])

  return result
}
