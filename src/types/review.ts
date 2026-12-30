export interface Review {
  id: number
  customerName: string
  rating: number
  comment: string | null
  createdAt: string
}

export interface ReviewInput {
  bookingItemId: number
  rating: number
  comment: string
}
