import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { listCars } from '../../api/carApi'
import { listCategories } from '../../api/categoryApi'
import CarCard from '../../components/cars/CarCard'
import { useFetch } from '../../hooks/useFetch'
import { BRAND_IMAGE, CATEGORY_IMAGES, FALLBACK_CAR_IMAGE, HERO_IMAGE } from '../../utils/constants'

const STEPS = [
  ['Register', 'Create your account as an individual or as a company in under a minute.'],
  ['Get verified', 'Upload your ID or passport and both sides of your driving license. We review them quickly.'],
  ['Request your cars', 'Pick one or several cars, choose dates for each, and decide between office pickup or delivery.'],
  ['Drive', 'Once we approve your request, pay online and the keys are yours.'],
]

// The first page of the website.
export default function HomePage() {
  const categories = useFetch(listCategories)
  const featured = useFetch(() => listCars({ sort: 'price-desc', limit: 3 }))

  return (
    <>
      <section className="hero" style={{ '--hero-img': `url(${HERO_IMAGE})` } as CSSProperties}>
        <div className="hero-content">
          <p className="hero-tag">Car rental made simple</p>
          <h1>
            Drive with
            <br />
            <span className="gradient-text">Ease.</span>
          </h1>
          <p className="hero-description">
            From city cars to luxury SUVs, rent one car or a whole fleet for your company. Choose your dates, pick it up at our office
            or have it delivered to your door.
          </p>
          <div className="hero-actions">
            <Link to="/cars" className="btn btn-primary">
              Explore cars <span aria-hidden="true">↗</span>
            </Link>
            <Link to="/register" className="btn btn-secondary">
              Create account
            </Link>
          </div>
        </div>
        <div className="hero-bottom" aria-hidden="true">
          <span>Office pickup</span>
          <span>Door delivery</span>
          <span>Verified drivers</span>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Find your drive</p>
            <h2>Our categories</h2>
          </div>
          <Link to="/cars" className="section-link">
            All cars
          </Link>
        </div>
        <div className="category-grid">
          {(categories.data ?? []).slice(0, 6).map((category) => (
            <Link
              key={category.id}
              to={`/cars?category=${category.id}`}
              className="category-card"
              style={{ '--cat-img': `url("${CATEGORY_IMAGES[category.name] ?? FALLBACK_CAR_IMAGE}")` } as CSSProperties}
            >
              <div className="category-overlay" />
              <div className="category-content">
                <h3>{category.name}</h3>
                <span>View cars ↗</span>
              </div>
            </Link>
          ))}
          {categories.loading && [1, 2, 3].map((n) => <div key={n} className="skeleton skeleton-card" />)}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">How it works</p>
            <h2>Four steps</h2>
          </div>
        </div>
        <div className="steps-grid">
          {STEPS.map(([title, text], index) => (
            <article key={title} className="step-card">
              <span className="step-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="brand-section" style={{ '--brand-img': `url(${BRAND_IMAGE})` } as CSSProperties}>
        <div className="brand-content">
          <p>DriveEase for business</p>
          <h2>
            One account.
            <br />
            <span className="gradient-text">Your whole fleet.</span>
          </h2>
          <Link to="/register" className="btn btn-primary">
            Register your company ↗
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Top picks</p>
            <h2>Featured cars</h2>
          </div>
          <Link to="/cars" className="section-link">
            See all
          </Link>
        </div>
        <div className="car-grid">
          {featured.loading && [1, 2, 3].map((n) => <div key={n} className="skeleton skeleton-card" />)}
          {featured.data?.data.map((car) => <CarCard key={car.id} car={car} />)}
        </div>
      </section>
    </>
  )
}
