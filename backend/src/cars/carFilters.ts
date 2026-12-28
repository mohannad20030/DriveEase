import { toSearchPattern } from '../utils/search.js'

const CAR_NAME = `(cars.brand || ' ' || cars.model)`

export interface CarFilters {
  search?: string
  categoryId?: number
  transmission?: string
  fuelType?: string
  minSeats?: number
  minPrice?: number
  maxPrice?: number
  featureIds?: number[]
}

// Builds the WHERE part of the SQL from the filters that the customer chose.
export function buildWhereClause(
  status: string | null,
  filters: CarFilters,
  searchPlates: boolean,
): { where: string; params: unknown[] } {
  const params: unknown[] = []
  const conditions: string[] = []

  // Adds one filter. The value is sent separately ($1, $2...), which protects us from SQL injection.
  function addCondition(value: unknown, makeCondition: (placeholder: string) => string) {
    params.push(value)
    const placeholder = `$${params.length}`
    conditions.push(makeCondition(placeholder))
  }

  if (status !== null) {
    addCondition(status, (placeholder) => `cars.car_status = ${placeholder}`)
  }

  if (filters.search) {
    const searchPattern = toSearchPattern(filters.search)
    if (searchPlates) {
      addCondition(
        searchPattern,
        (placeholder) => `(${CAR_NAME} ILIKE ${placeholder} OR cars.license_plate ILIKE ${placeholder})`,
      )
    } else {
      addCondition(searchPattern, (placeholder) => `${CAR_NAME} ILIKE ${placeholder}`)
    }
  }

  if (filters.categoryId !== undefined) {
    addCondition(filters.categoryId, (placeholder) => `cars.category_id = ${placeholder}`)
  }
  if (filters.transmission) {
    addCondition(filters.transmission, (placeholder) => `cars.transmission = ${placeholder}`)
  }
  if (filters.fuelType) {
    addCondition(filters.fuelType, (placeholder) => `cars.fuel_type = ${placeholder}`)
  }
  if (filters.minSeats !== undefined) {
    addCondition(filters.minSeats, (placeholder) => `cars.seats >= ${placeholder}`)
  }
  if (filters.minPrice !== undefined) {
    addCondition(filters.minPrice, (placeholder) => `cars.daily_price >= ${placeholder}`)
  }
  if (filters.maxPrice !== undefined) {
    addCondition(filters.maxPrice, (placeholder) => `cars.daily_price <= ${placeholder}`)
  }

  if (filters.featureIds && filters.featureIds.length > 0) {
    const requiredFeatureCount = filters.featureIds.length
    addCondition(
      filters.featureIds,
      (placeholder) => `(
        SELECT COUNT(*) FROM car_features
        WHERE car_features.car_id = cars.id AND car_features.feature_id = ANY(${placeholder}::int[])
      ) = ${requiredFeatureCount}`,
    )
  }

  if (conditions.length === 0) {
    return { where: 'TRUE', params }
  }
  return { where: conditions.join(' AND '), params }
}
