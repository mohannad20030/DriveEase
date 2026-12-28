import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react'
import { errorMessage } from '../api/client'

export interface FetchState<T> {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
  refresh: () => Promise<void>
  setData: (data: T | null) => void
}

/**
 * Runs an async loader when the component mounts and whenever `deps` change.
 * Ignores results from older requests so fast filter changes never show stale data.
 */
export function useFetch<T>(loader: () => Promise<T>, deps: DependencyList = []): FetchState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const requestId = useRef(0)
  const refreshId = useRef(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    const id = ++requestId.current
    setLoading(true)
    setError(null)
    loaderRef
      .current()
      .then((result) => {
        if (id === requestId.current) setData(result)
      })
      .catch((err: unknown) => {
        if (id === requestId.current) setError(errorMessage(err))
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  // Loads the data again and shows that it is loading.
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  // Loads the data again without showing that it is loading.
  const refresh = useCallback(() => {
    const request = requestId.current
    const id = ++refreshId.current
    // Checks that no newer request started, so old data never replaces new data.
    const isNewest = () => request === requestId.current && id === refreshId.current

    return loaderRef
      .current()
      .then((result) => {
        if (isNewest()) setData(result)
      })
      .catch(() => undefined)
  }, [])

  // Changes the data directly, without a new request.
  const replaceData = useCallback((newData: T | null) => {
    refreshId.current++
    setData(newData)
  }, [])

  return { data, loading, error, reload, refresh, setData: replaceData }
}
