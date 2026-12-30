import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import CarCard from '../../components/cars/CarCard'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import { useFavorites } from '../../hooks/useFavorites'

// The page with the favorite cars of the customer.
export default function FavoritesPage() {
  const { cars, loading, error, reload } = useFavorites()

  useEffect(() => {
    reload()
  }, [reload])

  return (
    <>
      <PageTitle eyebrow="My account" title="Favorites" lead="The cars you saved for later." />

      {error ? (
        <ErrorMessage message={error} onRetry={reload} />
      ) : loading && cars.length === 0 ? (
        <Loader />
      ) : cars.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon="♥"
            title="No favorites yet"
            message="Press the heart on a car to save it here."
            action={
              <Link to="/cars" className="btn btn-primary btn-sm">
                Browse cars
              </Link>
            }
          />
        </section>
      ) : (
        <div className="car-grid favorites-grid">
          {cars.map((car) => (
            <CarCard key={car.id} car={car} />
          ))}
        </div>
      )}
    </>
  )
}
