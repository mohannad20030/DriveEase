const FIVE_STARS = [1, 2, 3, 4, 5]

// Shows a rating as stars, for example 4 full stars and 1 empty star.
export default function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {FIVE_STARS.map((star) => (
        <span key={star} className={star <= Math.round(rating) ? 'full' : ''} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  )
}
