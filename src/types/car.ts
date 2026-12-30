export type CarStatus = 'Active' | 'Inactive' | 'Under Maintenance' | 'Retired'

export interface Category {
  id: number
  name: string
  description: string | null
}

export interface Feature {
  id: number
  name: string
  description: string | null
}

export interface CarImage {
  id: number
  carId: number
  imageUrl: string
  imageType: 'Exterior' | 'Interior' | null
  isPrimary: boolean
}

export interface Car {
  id: number
  categoryId: number | null
  categoryName: string | null
  brand: string
  model: string
  year: number
  licensePlate: string
  color: string | null
  description: string
  dailyPrice: number
  weeklyPrice: number | null
  monthlyPrice: number | null
  transmission: string
  fuelType: string
  engineCapacity: string | null
  horsepower: number | null
  fuelConsumption: number | null
  seats: number
  doors: number
  mileagePolicy: string | null
  carStatus: CarStatus
  createdAt: string
  averageRating: number | null
  reviewCount: number
  images: CarImage[]
  features: Feature[]
}

export interface CarFilters {
  search?: string
  categoryId?: number
  transmission?: string
  fuelType?: string
  minSeats?: number
  minPrice?: number
  maxPrice?: number
  featureIds?: number[]
  sort?: 'newest' | 'price-asc' | 'price-desc' | 'name' | 'rating'
  status?: CarStatus | 'All'
  page?: number
  limit?: number
}

export interface CarInput {
  categoryId: number | null
  brand: string
  model: string
  year: number
  licensePlate: string
  color: string | null
  description: string
  dailyPrice: number
  weeklyPrice: number | null
  monthlyPrice: number | null
  transmission: string
  fuelType: string
  engineCapacity: string | null
  horsepower: number | null
  fuelConsumption: number | null
  seats: number
  doors: number
  mileagePolicy: string | null
  carStatus: CarStatus
  featureIds: number[]
  images: { imageUrl: string; imageType: 'Exterior' | 'Interior'; isPrimary: boolean }[]
}

export interface Availability {
  available: boolean
  reason: string | null
}
