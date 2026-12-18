export interface ApiErrorBody {
  error: string
  details?: Record<string, string>
}

export interface Paginated<T> {
  data: T[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ListParams {
  page?: number
  limit?: number
  search?: string
  [key: string]: string | number | boolean | undefined
}
