import { useEffect, useState, type DependencyList } from 'react'

/** Page number that jumps back to 1 whenever one of the filters in `resetOn` changes. */
export function usePagination(resetOn: DependencyList = []) {
  const [page, setPage] = useState(1)
  useEffect(() => {
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetOn)
  return { page, setPage }
}
