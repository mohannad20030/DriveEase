import type { Category, CarFilters as Filters, Feature } from '../../types/car'
import { FUEL_TYPES, TRANSMISSIONS } from '../../utils/constants'
import Button from '../common/Button'
import Select from '../common/Select'

interface CarFiltersProps {
  filters: Filters
  categories: Category[]
  features: Feature[]
  onChange: (changes: Partial<Filters>) => void
  onReset: () => void
  open: boolean
}

// The filters of the cars page.
export default function CarFilters({ filters, categories, features, onChange, onReset, open }: CarFiltersProps) {
  // Changes text to a number. Empty text means no filter.
  const num = (value: string) => (value === '' ? undefined : Number(value))

  return (
    <aside className={`panel filters-panel ${open ? 'open' : ''}`} aria-label="Filters">
      <h2 className="panel-title">Filters</h2>
      <Select
        label="Category"
        placeholder="All categories"
        value={filters.categoryId ?? ''}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
        onChange={(e) => onChange({ categoryId: num(e.target.value) })}
      />
      <Select
        label="Transmission"
        placeholder="Any"
        value={filters.transmission ?? ''}
        options={TRANSMISSIONS}
        onChange={(e) => onChange({ transmission: e.target.value || undefined })}
      />
      <Select
        label="Fuel type"
        placeholder="Any"
        value={filters.fuelType ?? ''}
        options={FUEL_TYPES}
        onChange={(e) => onChange({ fuelType: e.target.value || undefined })}
      />
      <Select
        label="Seats"
        placeholder="Any"
        value={filters.minSeats ?? ''}
        options={[2, 4, 5, 7].map((n) => ({ value: n, label: `${n}+ seats` }))}
        onChange={(e) => onChange({ minSeats: num(e.target.value) })}
      />
      <div className="field">
        <span className="field-label">Price per day ($)</span>
        <div className="price-range">
          <input
            type="number"
            min={0}
            placeholder="Min"
            aria-label="Minimum price per day"
            value={filters.minPrice ?? ''}
            onChange={(e) => onChange({ minPrice: num(e.target.value) })}
          />
          <input
            type="number"
            min={0}
            placeholder="Max"
            aria-label="Maximum price per day"
            value={filters.maxPrice ?? ''}
            onChange={(e) => onChange({ maxPrice: num(e.target.value) })}
          />
        </div>
      </div>
      {features.length > 0 && (
        <div className="field">
          <span className="field-label">Features</span>
          <div className="feature-filter">
            {features.map((f) => {
              const checked = filters.featureIds?.includes(f.id) ?? false
              return (
                <label key={f.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onChange({
                        featureIds: checked
                          ? filters.featureIds?.filter((id) => id !== f.id)
                          : [...(filters.featureIds ?? []), f.id],
                      })
                    }
                  />
                  {f.name}
                </label>
              )
            })}
          </div>
        </div>
      )}
      <Button variant="secondary" size="sm" onClick={onReset}>
        Clear filters
      </Button>
    </aside>
  )
}
