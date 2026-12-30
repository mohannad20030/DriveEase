import { useEffect, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router-dom'
import { listCars } from '../../api/carApi'
import { listCategories } from '../../api/categoryApi'
import { listFeatures } from '../../api/featureApi'
import CarCard from '../../components/cars/CarCard'
import CarFilters from '../../components/cars/CarFilters'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Pagination from '../../components/common/Pagination'
import SearchBar from '../../components/common/SearchBar'
import Select from '../../components/common/Select'
import { useDebounce } from '../../hooks/useDebounce'
import { useFetch } from '../../hooks/useFetch'
import type { CarFilters as Filters } from '../../types/car'
import { PAGE_SIZE } from '../../utils/constants'

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Best rated' },
  { value: 'name', label: 'Name (A–Z)' },
]

// The page with all the cars, the search and the filters.
export default function CarsPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const [filters, setFilters] = useState<Filters>(() => ({
    categoryId: params.get('category') ? Number(params.get('category')) : undefined,
    sort: 'newest',
  }))
  const [page, setPage] = useState(1)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const debouncedSearch = useDebounce(search)

  const categories = useFetch(listCategories)
  const features = useFetch(listFeatures)
  const cars = useFetch(
    () => listCars({ ...filters, search: debouncedSearch || undefined, page, limit: PAGE_SIZE }),
    [JSON.stringify(filters), debouncedSearch, page],
  )

  useEffect(() => {
    const next = new URLSearchParams()
    if (filters.categoryId) next.set('category', String(filters.categoryId))
    if (debouncedSearch) next.set('search', debouncedSearch)
    setParams(next, { replace: true })
  }, [filters.categoryId, debouncedSearch, setParams])

  // Changes the filters and goes back to page 1.
  const change = (changes: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...changes }))
    setPage(1)
  }

  return (
    <>
      <section className="page-header" style={{ '--header-img': 'url(https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=2000&q=80)' } as CSSProperties}>
        <h1>Explore our cars</h1>
        <p>Pick a car. Pick your dates. We handle the rest.</p>
      </section>

      <div className="cars-layout">
        <CarFilters
          open={filtersOpen}
          filters={filters}
          categories={categories.data ?? []}
          features={features.data ?? []}
          onChange={change}
          onReset={() => {
            setFilters({ sort: filters.sort })
            setSearch('')
            setPage(1)
          }}
        />

        <div>
          <div className="stack" style={{ marginBottom: 22 }}>
            <SearchBar value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search by brand or model…" />
          </div>
          <div className="results-bar">
            <span className="results-count">{cars.data ? `${cars.data.total} cars found` : 'Searching…'}</span>
            <div className="row">
              <Button variant="secondary" size="sm" className="filters-open-btn" onClick={() => setFiltersOpen((o) => !o)}>
                {filtersOpen ? 'Hide filters' : 'Filters'}
              </Button>
              <Select
                aria-label="Sort cars"
                value={filters.sort}
                options={SORTS}
                onChange={(e) => change({ sort: e.target.value as Filters['sort'] })}
              />
            </div>
          </div>

          {cars.error ? (
            <ErrorMessage message={cars.error} onRetry={cars.reload} />
          ) : cars.loading && !cars.data ? (
            <div className="car-grid">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="skeleton skeleton-card" />
              ))}
            </div>
          ) : cars.data && cars.data.data.length === 0 ? (
            <EmptyState title="No cars match" message="Try removing a filter or searching for another brand." />
          ) : (
            <div className="car-grid" style={{ opacity: cars.loading ? 0.5 : 1 }}>
              {cars.data?.data.map((car) => <CarCard key={car.id} car={car} />)}
            </div>
          )}

          {cars.data && (
            <Pagination
              page={cars.data.page}
              totalPages={cars.data.totalPages}
              onChange={(p) => {
                setPage(p)
                window.scrollTo({ top: 300, behavior: 'smooth' })
              }}
            />
          )}
        </div>
      </div>
      <div style={{ height: 100 }} />
    </>
  )
}
